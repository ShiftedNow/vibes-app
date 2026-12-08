-- Vibes, stage 1: profiles, vibes and "What's your vibe now?"
-- Run this once in the Supabase SQL editor (or with `supabase db push`).

-- ---------------------------------------------------------------
-- Profiles: one row per person, created during onboarding
-- ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  birthdate date not null,
  bio text check (char_length(bio) <= 300),
  photo_path text,
  neighbourhood text check (char_length(neighbourhood) <= 60),
  open_to text not null default 'Anything' check (open_to in ('Date', 'Friends', 'Group', 'Anything')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Everyone on Vibes must be 18 or over.
create or replace function public.enforce_adult()
returns trigger language plpgsql as $$
begin
  if new.birthdate > (current_date - interval '18 years') then
    raise exception 'You must be 18 or over to use Vibes';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_adult before insert or update on public.profiles
  for each row execute function public.enforce_adult();

alter table public.profiles enable row level security;

-- Signed-in people can see profiles, but never the birthdate (see the view below).
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Public face of a profile: age instead of birthdate.
create view public.public_profiles with (security_invoker = false) as
  select id, display_name, bio, photo_path, neighbourhood, open_to,
         extract(year from age(birthdate))::int as age
  from public.profiles;
revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

-- ---------------------------------------------------------------
-- Vibe families and vibes (official ones plus ones people create)
-- ---------------------------------------------------------------
create table public.vibe_families (
  slug text primary key,
  name text not null,
  color1 text not null,
  color2 text not null,
  sort int not null default 0
);

create table public.vibes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  family text not null references public.vibe_families (slug),
  color1 text not null check (color1 ~ '^#[0-9a-fA-F]{6}$'),
  color2 text not null check (color2 ~ '^#[0-9a-fA-F]{6}$'),
  is_official boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index vibes_name_unique on public.vibes (lower(name));

alter table public.vibe_families enable row level security;
alter table public.vibes enable row level security;
create policy "families: read" on public.vibe_families for select to authenticated, anon using (true);
create policy "vibes: read" on public.vibes for select to authenticated, anon using (true);
-- New vibes are only created through create_vibe() below.

-- ---------------------------------------------------------------
-- Current vibe: what someone feels right now, and roughly where
-- ---------------------------------------------------------------
create table public.current_vibes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  vibe_id uuid not null references public.vibes (id),
  line text check (char_length(line) <= 120),
  energy int not null default 50 check (energy between 0 and 100),
  open_to text not null default 'Anything' check (open_to in ('Date', 'Friends', 'Group', 'Anything')),
  until timestamptz not null,
  -- Rounded to about 100 m so nobody's exact location is stored.
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);
create index current_vibes_until on public.current_vibes (until);
create index current_vibes_latlng on public.current_vibes (lat, lng);

alter table public.current_vibes enable row level security;
-- People read and remove only their own row; others are seen through people_near_me().
create policy "current vibe: read own" on public.current_vibes
  for select to authenticated using (user_id = auth.uid());
create policy "current vibe: delete own" on public.current_vibes
  for delete to authenticated using (user_id = auth.uid());

-- Distance in km between two points (haversine).
create or replace function public.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- Create a new vibe in someone's own words, or return the existing one with that name.
create or replace function public.create_vibe(p_name text, p_family text, p_color1 text, p_color2 text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into v_id from vibes where lower(name) = lower(trim(p_name));
  if v_id is not null then return v_id; end if;
  insert into vibes (name, family, color1, color2, created_by)
  values (trim(p_name), p_family, p_color1, p_color2, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Set (or replace) my vibe now.
create or replace function public.set_my_vibe(
  p_vibe_id uuid, p_line text, p_energy int, p_open_to text, p_hours int,
  p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_hours not between 1 and 72 then raise exception 'A vibe lasts between 1 and 72 hours'; end if;
  insert into current_vibes (user_id, vibe_id, line, energy, open_to, until, lat, lng, updated_at)
  values (auth.uid(), p_vibe_id, nullif(trim(p_line), ''), p_energy, p_open_to,
          now() + make_interval(hours => p_hours),
          round(p_lat::numeric, 3)::double precision, round(p_lng::numeric, 3)::double precision, now())
  on conflict (user_id) do update set
    vibe_id = excluded.vibe_id, line = excluded.line, energy = excluded.energy,
    open_to = excluded.open_to, until = excluded.until,
    lat = coalesce(excluded.lat, current_vibes.lat), lng = coalesce(excluded.lng, current_vibes.lng),
    updated_at = now();
end $$;

-- People glowing near me right now: same vibe first, then the same family.
-- Returns distance rounded to 0.1 km, never coordinates.
create or replace function public.people_near_me(p_radius_km double precision default 5)
returns table (
  user_id uuid, display_name text, age int, photo_path text, open_to text,
  vibe_id uuid, vibe_name text, family text, color1 text, color2 text,
  line text, energy int, km numeric, same_vibe boolean, until timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (
    select cv.lat, cv.lng, cv.vibe_id, v.family
    from current_vibes cv join vibes v on v.id = cv.vibe_id
    where cv.user_id = auth.uid() and cv.lat is not null
  )
  select p.id, p.display_name, extract(year from age(p.birthdate))::int, p.photo_path, cv.open_to,
         v.id, v.name, v.family, v.color1, v.color2,
         cv.line, cv.energy,
         round(km_between(me.lat, me.lng, cv.lat, cv.lng)::numeric, 1),
         cv.vibe_id = me.vibe_id, cv.until
  from me
  join current_vibes cv on cv.user_id <> auth.uid() and cv.until > now() and cv.lat is not null
    -- quick box filter before the exact distance
    and cv.lat between me.lat - p_radius_km / 111.0 and me.lat + p_radius_km / 111.0
  join vibes v on v.id = cv.vibe_id
  join profiles p on p.id = cv.user_id
  where (cv.vibe_id = me.vibe_id or v.family = me.family)
    and km_between(me.lat, me.lng, cv.lat, cv.lng) <= least(p_radius_km, 50)
  order by (cv.vibe_id = me.vibe_id) desc, km_between(me.lat, me.lng, cv.lat, cv.lng)
  limit 100
$$;

-- How many people glow with each vibe right now (for the Explore page).
create or replace function public.vibe_counts()
returns table (vibe_id uuid, people bigint)
language sql stable security definer set search_path = public as $$
  select vibe_id, count(*) from current_vibes where until > now() group by vibe_id
$$;

revoke execute on function public.create_vibe, public.set_my_vibe, public.people_near_me, public.vibe_counts from public, anon;
grant execute on function public.create_vibe, public.set_my_vibe, public.people_near_me, public.vibe_counts to authenticated;

-- ---------------------------------------------------------------
-- Profile photos: public bucket, each person writes only their own folder
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;
create policy "avatars: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------
-- Starting families and vibes
-- ---------------------------------------------------------------
insert into public.vibe_families (slug, name, color1, color2, sort) values
  ('romance', 'Romance', '#ff3d6e', '#7a1035', 1),
  ('night-out', 'Night out', '#ff7a3d', '#b0174f', 2),
  ('chill', 'Chill', '#8f6bff', '#1d1550', 3),
  ('adventure', 'Adventure', '#ffae3d', '#a8323e', 4),
  ('learn-create', 'Learn & create', '#38d6c8', '#233a7a', 5),
  ('food-drink', 'Food & drink', '#ffd166', '#b73a2c', 6),
  ('wellness', 'Wellness', '#7be0a0', '#1f5c4a', 7),
  ('deep-talk', 'Deep talk', '#6fa8ff', '#2a1b5e', 8),
  ('play', 'Play', '#ff8fd0', '#5a1f6e', 9);

insert into public.vibes (name, family, color1, color2, is_official)
select n, f, fam.color1, fam.color2, true
from (values
  ('Wine & deep talk','romance'),('Slow coffee date','romance'),('Candlelit dinner','romance'),
  ('Slow dance in the kitchen','romance'),('Love letters & poetry','romance'),('Flirty and curious','romance'),
  ('Dance tonight','night-out'),('Karaoke chaos','night-out'),('Live music','night-out'),('Rooftop drinks','night-out'),('Comedy club','night-out'),
  ('Stargazing','chill'),('Sunday reset','chill'),('Movie night in','chill'),('Rainy day reads','chill'),('Lazy picnic','chill'),
  ('Spontaneous adventure','adventure'),('Sunrise hike','adventure'),('Road trip','adventure'),('Wild swimming','adventure'),('Climbing','adventure'),
  ('Learn something new','learn-create'),('Gallery & art','learn-create'),('Photo walk','learn-create'),('Write together','learn-create'),('Jam session','learn-create'),('Language swap','learn-create'),
  ('Late-night food','food-drink'),('Cook together','food-drink'),('Street food hunt','food-drink'),('Cocktail making','food-drink'),
  ('Yoga & breathe','wellness'),('Run club','wellness'),('Sauna & cold plunge','wellness'),('Meditation','wellness'),
  ('Talk about life','deep-talk'),('Philosophy at 2 AM','deep-talk'),('Need a listener','deep-talk'),('Dreams & big plans','deep-talk'),
  ('Board games','play'),('Gaming duo','play'),('Pickup football','play'),('Arcade night','play')
) as s(n, f)
join public.vibe_families fam on fam.slug = s.f;
