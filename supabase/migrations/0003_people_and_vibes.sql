-- Profiles, location, publishing vibes, discovery, matching and notifications.

-- ---------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------

-- The signed-in person, or an error a client can show as is.
create function private.me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := auth.uid(); p record;
begin
  if v_id is null then raise exception 'Please sign in first' using errcode = '28000'; end if;
  select status, suspended_until into p from public.profiles where id = v_id;
  if not found then raise exception 'Finish your profile first'; end if;
  if p.status = 'banned' then raise exception 'This account has been closed for breaking the community rules'; end if;
  if p.status = 'suspended' and p.suspended_until > now() then
    raise exception 'Your account is paused until %', to_char(p.suspended_until, 'FMDD Mon YYYY');
  end if;
  return v_id;
end $$;

create function private.is_active(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user
    and (status = 'active' or (status = 'suspended' and suspended_until <= now())))
$$;

create function private.rate_limit(p_user uuid, p_action text, p_max int, p_window interval, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_action, 0));
  if (select count(*) from private.rate_events where user_id = p_user and action = p_action and created_at > now() - p_window) >= p_max then
    raise exception '%', p_message using errcode = 'P0429';
  end if;
  insert into private.rate_events (user_id, action) values (p_user, p_action);
end $$;

create function private.connected(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.connections where user_a = least(p_a, p_b) and user_b = greatest(p_a, p_b))
$$;

-- Distances shown to people are rounded to 0.5 km, never below 0.5.
create function private.fuzzy_km(p_metres double precision) returns numeric
language sql immutable set search_path = '' as $$
  select greatest(0.5, round((p_metres / 500.0)::numeric) * 0.5)
$$;

-- Snap a position to a grid of about 500 m.
create function private.approximate(p_lat double precision, p_lng double precision) returns extensions.geography
language plpgsql immutable set search_path = '' as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'That location is not valid';
  end if;
  return extensions.st_setsrid(extensions.st_makepoint(
    round((p_lng / 0.005)::numeric) * 0.005, round((p_lat / 0.005)::numeric) * 0.005), 4326)::extensions.geography;
end $$;

create function private.is_online(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.user_preferences up on up.user_id = p.id
    where p.id = p_user and up.show_online and p.last_seen_at > now() - interval '2 minutes')
$$;

create function private.person_card(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.display_name, 'age', extract(year from age(p.birthdate))::int,
    'photo_path', p.photo_path, 'verified', p.verification = 'verified', 'online', private.is_online(p.id), 'is_demo', p.is_demo)
  from public.profiles p where p.id = p_user
$$;

-- Trim, collapse to null when empty.
create function private.clean(p_text text) returns text
language sql immutable set search_path = '' as $$ select nullif(btrim(p_text), '') $$;

-- When "tonight", "tomorrow" and so on start and end, in someone's own time zone.
-- A day runs until 3 AM, so at 1 AM "tonight" still means the night you are in.
create function private.vibe_window(p_slot text, p_tz text, p_now timestamptz default now())
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable set search_path = '' as $$
declare v_day date; v_dow int; v_friday date;
begin
  begin
    v_day := ((p_now at time zone p_tz) - interval '3 hours')::date;
  exception when others then raise exception 'Unknown time zone';
  end;
  v_dow := extract(isodow from v_day);
  if p_slot = 'hour' then
    starts_at := p_now; ends_at := p_now + interval '1 hour';
  elsif p_slot = 'tonight' then
    starts_at := greatest(p_now, (v_day + time '17:00') at time zone p_tz);
    ends_at := (v_day + 1 + time '03:00') at time zone p_tz;
  elsif p_slot = 'tomorrow' then
    starts_at := (v_day + 1 + time '06:00') at time zone p_tz;
    ends_at := (v_day + 2 + time '03:00') at time zone p_tz;
  elsif p_slot = 'weekend' then
    v_friday := v_day + (5 - v_dow); -- this week's Friday, already past on Saturday and Sunday
    starts_at := greatest(p_now, (v_friday + time '17:00') at time zone p_tz);
    ends_at := (v_friday + 3 + time '03:00') at time zone p_tz;
  else
    raise exception 'Choose when your vibe is for';
  end if;
  return next;
end $$;

-- 0 to 1: how alike two vibes are.
create function private.vibe_similarity(p_cat_a text, p_title_a text, p_preset_a uuid, p_cat_b text, p_title_b text, p_preset_b uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select case
    when p_preset_a = p_preset_b or lower(p_title_a) = lower(p_title_b) then 1.0
    when p_cat_a = p_cat_b then 0.65 + 0.25 * extensions.similarity(p_title_a, p_title_b)::numeric
    else greatest(
      coalesce((select weight from public.vibe_category_relations where category = p_cat_a and related = p_cat_b), 0),
      case when extensions.similarity(p_title_a, p_title_b) > 0.45 then 0.7 else 0 end)
  end
$$;

-- ---------------------------------------------------------------
-- Notifications: the only way a notification is ever created
-- ---------------------------------------------------------------
create function private.notify(p_user uuid, p_type text, p_title text, p_body text, p_data jsonb, p_actor uuid, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
declare pref public.user_preferences;
begin
  if p_user is null or p_user = p_actor or not private.is_active(p_user) then return; end if;
  if p_actor is not null and private.blocked_between(p_user, p_actor) then return; end if;
  select * into pref from public.user_preferences where user_id = p_user;
  if not (case
    when p_type = 'vibe_match' then pref.notify_vibes
    when p_type = 'plan_nearby' then pref.notify_plans
    when p_type like 'plan_%' then pref.notify_plan_updates
    when p_type like 'spark_%' then pref.notify_sparks
    when p_type = 'message' then pref.notify_messages
    else true end) then return; end if;
  -- Discovery alerts are capped, so a busy area never becomes noise.
  if p_type in ('vibe_match', 'plan_nearby') and (
    select count(*) from public.notifications where user_id = p_user and type in ('vibe_match', 'plan_nearby')
      and created_at > now() - interval '24 hours') >= 8 then return; end if;
  if p_type = 'message' then
    -- One line per conversation: a new message refreshes it instead of stacking up.
    insert into public.notifications (user_id, type, title, body, data, actor_id, dedupe_key)
    values (p_user, p_type, p_title, p_body, p_data, p_actor, p_dedupe)
    on conflict (user_id, dedupe_key) do update set title = excluded.title, body = excluded.body, data = excluded.data,
      actor_id = excluded.actor_id, read_at = null, pushed_at = null, created_at = now();
  else
    insert into public.notifications (user_id, type, title, body, data, actor_id, dedupe_key)
    values (p_user, p_type, p_title, p_body, p_data, p_actor, p_dedupe)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------
-- Profile
-- ---------------------------------------------------------------
create function private.profile_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger profiles_defaults after insert on public.profiles for each row execute function private.profile_defaults();

-- Creates or updates my profile. Keys left out of p stay as they are.
-- Date of birth can be set once: it decides who may be here.
create function public.save_my_profile(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid(); v_exists boolean; v_birth date; q jsonb; i int := 0;
begin
  if v_id is null then raise exception 'Please sign in first' using errcode = '28000'; end if;
  select true into v_exists from public.profiles where id = v_id;
  if v_exists then
    perform private.me();
  else
    v_birth := (p->>'birthdate')::date;
    if v_birth is null then raise exception 'Add your date of birth'; end if;
    if v_birth > current_date - interval '18 years' then raise exception 'You must be 18 or over to use Vibes'; end if;
    if v_birth < current_date - interval '110 years' then raise exception 'Check your date of birth'; end if;
    insert into public.profiles (id, display_name, birthdate)
    values (v_id, coalesce(private.clean(p->>'display_name'), ''), v_birth);
  end if;
  if p ? 'photo_path' and private.clean(p->>'photo_path') is not null
     and split_part(p->>'photo_path', '/', 1) <> v_id::text then raise exception 'That photo is not yours'; end if;
  if p ? 'interests' and jsonb_array_length(p->'interests') > 15 then raise exception 'Pick up to 15 interests'; end if;

  update public.profiles set
    display_name = case when p ? 'display_name' then coalesce(private.clean(p->>'display_name'), '') else display_name end,
    bio = case when p ? 'bio' then private.clean(p->>'bio') else bio end,
    photo_path = case when p ? 'photo_path' then private.clean(p->>'photo_path') else photo_path end,
    city = case when p ? 'city' then private.clean(p->>'city') else city end,
    gender = case when p ? 'gender' then private.clean(p->>'gender') else gender end,
    pronouns = case when p ? 'pronouns' then private.clean(p->>'pronouns') else pronouns end,
    social_style = case when p ? 'social_style' then private.clean(p->>'social_style') else social_style end,
    group_preference = case when p ? 'group_preference' then private.clean(p->>'group_preference') else group_preference end,
    connection_types = case when p ? 'connection_types'
      then array(select distinct jsonb_array_elements_text(p->'connection_types')) else connection_types end,
    favourite_activities = case when p ? 'favourite_activities'
      then array(select left(btrim(x), 40) from jsonb_array_elements_text(p->'favourite_activities') x where btrim(x) <> '')
      else favourite_activities end
  where id = v_id;

  if p ? 'interests' then
    delete from public.user_interests where user_id = v_id;
    insert into public.user_interests (user_id, interest)
    select distinct v_id, i2.slug from jsonb_array_elements_text(p->'interests') x join public.interests i2 on i2.slug = x;
  end if;
  if p ? 'prompts' then
    delete from public.profile_prompts where user_id = v_id;
    for q in select * from jsonb_array_elements(p->'prompts') loop
      if private.clean(q->>'answer') is null then continue; end if;
      i := i + 1;
      if i > 3 then raise exception 'Pick up to 3 prompts'; end if;
      insert into public.profile_prompts values (v_id, i, btrim(q->>'question'), btrim(q->>'answer'));
    end loop;
  end if;
  return public.my_profile();
end $$;

create function public.my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'display_name', p.display_name, 'birthdate', p.birthdate, 'age', extract(year from age(p.birthdate))::int,
    'bio', p.bio, 'photo_path', p.photo_path, 'city', p.city, 'gender', p.gender, 'pronouns', p.pronouns,
    'connection_types', p.connection_types, 'social_style', p.social_style, 'group_preference', p.group_preference,
    'favourite_activities', p.favourite_activities, 'verification', p.verification, 'role', p.role, 'status', p.status,
    'suspended_until', p.suspended_until, 'is_demo', p.is_demo,
    'interests', coalesce((select jsonb_agg(interest order by interest) from public.user_interests where user_id = p.id), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('question', question, 'answer', answer) order by position)
      from public.profile_prompts where user_id = p.id), '[]'),
    'location', (select jsonb_build_object('area_label', l.area_label, 'updated_at', l.updated_at,
      'lat', extensions.st_y(l.geog::extensions.geometry), 'lng', extensions.st_x(l.geog::extensions.geometry))
      from public.user_locations l where l.user_id = p.id))
  from public.profiles p where p.id = auth.uid()
$$;

create function public.touch_presence() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = auth.uid()
$$;
-- Presence touches must not count as profile edits or re-check the birthdate.
drop trigger profiles_adult on public.profiles;
create trigger profiles_adult before insert or update of display_name, birthdate, bio, photo_path, city on public.profiles
  for each row execute function public.enforce_adult();

create function public.set_my_location(p_lat double precision, p_lng double precision, p_area_label text default null, p_tz text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me();
begin
  perform private.rate_limit(v_id, 'location', 30, interval '1 hour', 'You are changing location too often. Try again later.');
  insert into public.user_locations (user_id, geog, area_label)
  values (v_id, private.approximate(p_lat, p_lng), left(private.clean(p_area_label), 60))
  on conflict (user_id) do update set geog = excluded.geog, area_label = excluded.area_label, updated_at = now();
  if p_tz is not null then
    perform private.vibe_window('hour', p_tz); -- rejects unknown time zones
    update public.user_preferences set timezone = p_tz where user_id = v_id;
  end if;
end $$;

create function public.clear_my_location() returns void
language sql security definer set search_path = '' as $$ delete from public.user_locations where user_id = auth.uid() $$;

-- ---------------------------------------------------------------
-- Publishing a vibe
-- ---------------------------------------------------------------
create function private.vibe_json(v public.vibes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'title', v.title, 'description', v.description, 'emoji', coalesce(v.emoji, c.emoji),
    'category', v.category, 'category_name', c.name, 'color1', c.color1, 'color2', c.color2, 'preset_id', v.preset_id,
    'energy', v.energy, 'visibility', v.visibility, 'connection_types', v.connection_types, 'availability', v.availability,
    'slot', v.slot, 'starts_at', v.starts_at, 'ends_at', v.ends_at, 'is_live', v.starts_at <= now() and v.ends_at > now(),
    'created_at', v.created_at)
  from public.vibe_categories c where c.slug = v.category
$$;

-- Records who feels the same, and tells people who opted in and are close enough.
create function private.match_and_notify(p_vibe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vibes; my_geog extensions.geography; my_radius numeric; my_discoverable boolean; r record; n int; v_when text;
begin
  select * into v from public.vibes where id = p_vibe;
  select l.geog, up.radius_km, up.discoverable into my_geog, my_radius, my_discoverable
  from public.user_locations l join public.user_preferences up using (user_id) where l.user_id = v.user_id;
  if my_geog is null or not my_discoverable or v.visibility <> 'nearby' then return; end if;

  -- People whose own vibe overlaps in time, place and feeling
  insert into public.vibe_matches (vibe_id, matched_vibe_id, similarity)
  select a, b, s from (
    select v.id as a, o.id as b, o.sim as s from (
      select o.id, o.user_id, private.vibe_similarity(v.category, v.title, v.preset_id, o.category, o.title, o.preset_id) as sim
      from public.user_locations l
      join public.vibes o on o.user_id = l.user_id
      join public.user_preferences up on up.user_id = l.user_id
      where extensions.st_dwithin(l.geog, my_geog, least(my_radius, up.radius_km) * 1000)
        and o.user_id <> v.user_id and o.status = 'active' and o.moderation = 'visible' and o.visibility = 'nearby'
        and o.starts_at < v.ends_at and o.ends_at > greatest(v.starts_at, now())
        and o.availability <> 'busy' and up.discoverable
        and private.is_active(o.user_id) and not private.blocked_between(o.user_id, v.user_id)
      limit 500) o
    where o.sim >= 0.65) m
  on conflict do nothing;
  insert into public.vibe_matches (vibe_id, matched_vibe_id, similarity)
  select matched_vibe_id, vibe_id, similarity from public.vibe_matches where vibe_id = v.id on conflict do nothing;

  v_when := case v.slot when 'hour' then 'right now' when 'tonight' then 'tonight' when 'tomorrow' then 'tomorrow'
    when 'weekend' then 'this weekend' else 'soon' end;

  -- Tell each matched person how many people now share their vibe (at 1, 2, 3, 5, 10 and 25)
  for r in
    select o.id, o.user_id, o.title,
      (select count(distinct x.user_id) from public.vibe_matches m2 join public.vibes x on x.id = m2.matched_vibe_id
        where m2.vibe_id = o.id and x.status = 'active' and x.ends_at > now()) as total
    from public.vibe_matches m join public.vibes o on o.id = m.matched_vibe_id where m.vibe_id = v.id
  loop
    if r.total in (1, 2, 3, 5, 10, 25) then
      perform private.notify(r.user_id, 'vibe_match',
        case when r.total = 1 then 'Someone near you is feeling the same vibe' else r.total || ' people near you are feeling the same vibe' end,
        '“' || v.title || '” ' || v_when, jsonb_build_object('vibe_id', v.id, 'category', v.category), v.user_id,
        'match:' || r.id || ':' || r.total);
    end if;
  end loop;
  -- And the person who just published
  select count(distinct x.user_id) into n from public.vibe_matches m join public.vibes x on x.id = m.matched_vibe_id
    where m.vibe_id = v.id and x.status = 'active';
  if n > 0 then
    perform private.notify(v.user_id, 'vibe_match',
      case when n = 1 then 'Someone near you is feeling the same vibe' else n || ' people near you are feeling the same vibe' end,
      '“' || v.title || '” ' || v_when, jsonb_build_object('vibe_id', v.id, 'category', v.category), null, 'match:' || v.id || ':' || n);
  end if;

  -- People without a matching vibe set, whose interests fit this one
  if v.availability <> 'busy' then
    for r in
      select l.user_id from public.user_locations l
      join public.user_preferences up on up.user_id = l.user_id
      where extensions.st_dwithin(l.geog, my_geog, least(my_radius, up.radius_km) * 1000)
        and l.user_id <> v.user_id and up.discoverable and up.notify_vibes and l.updated_at > now() - interval '14 days'
        and exists (select 1 from public.user_interests ui join public.interests i on i.slug = ui.interest
          where ui.user_id = l.user_id and i.category = v.category)
        and not exists (select 1 from public.vibe_matches m join public.vibes o on o.id = m.matched_vibe_id
          where m.vibe_id = v.id and o.user_id = l.user_id)
        and not exists (select 1 from public.vibes b where b.user_id = l.user_id and b.status = 'active'
          and b.availability = 'busy' and b.starts_at < v.ends_at and b.ends_at > v.starts_at)
      order by extensions.st_distance(l.geog, my_geog) limit 200
    loop
      perform private.notify(r.user_id, 'vibe_match', 'Someone nearby is up for something you like',
        '“' || v.title || '” ' || v_when, jsonb_build_object('vibe_id', v.id, 'category', v.category), v.user_id,
        'interest:' || v.category || ':' || current_date);
    end loop;
  end if;
end $$;

-- Publishing into a slot you already use replaces that vibe. Other slots stay.
create function public.publish_vibe(
  p_title text, p_category text, p_slot text, p_tz text,
  p_preset_id uuid default null, p_description text default null, p_emoji text default null, p_energy int default 50,
  p_visibility text default 'nearby', p_connection_types text[] default null, p_availability text default 'available',
  p_starts_at timestamptz default null, p_ends_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); w record; v public.vibes; pre public.vibe_presets;
begin
  perform private.rate_limit(v_id, 'publish_vibe', 12, interval '1 hour', 'That is a lot of vibes. Take a breath and try again later.');
  if p_slot = 'custom' then
    if p_ends_at is null then raise exception 'Choose when your vibe ends'; end if;
    select greatest(coalesce(p_starts_at, now()), now()) as starts_at, p_ends_at as ends_at into w;
    if w.starts_at > now() + interval '14 days' then raise exception 'Vibes can start up to 14 days ahead'; end if;
    if w.ends_at < w.starts_at + interval '15 minutes' then raise exception 'A vibe lasts at least 15 minutes'; end if;
    if w.ends_at > w.starts_at + interval '72 hours' then raise exception 'A vibe lasts up to 3 days'; end if;
  else
    select * into w from private.vibe_window(p_slot, p_tz);
  end if;
  if p_preset_id is not null then
    select * into pre from public.vibe_presets where id = p_preset_id and is_active;
    if not found then raise exception 'That vibe is no longer available'; end if;
  end if;
  if not exists (select 1 from public.vibe_categories where slug = coalesce(pre.category, p_category) and is_active) then
    raise exception 'Pick a category';
  end if;
  if char_length(coalesce(private.clean(p_title), '')) < 2 and pre.id is null then raise exception 'Give your vibe a name'; end if;

  update public.vibes set status = case when ends_at <= now() then 'expired' else 'replaced' end, updated_at = now()
  where user_id = v_id and slot = p_slot and status = 'active';
  insert into public.vibes (user_id, preset_id, category, title, description, emoji, energy, visibility, connection_types,
    availability, slot, starts_at, ends_at)
  values (v_id, pre.id, coalesce(pre.category, p_category), coalesce(private.clean(p_title), pre.name), private.clean(p_description),
    coalesce(private.clean(p_emoji), pre.emoji), p_energy, p_visibility,
    coalesce(p_connection_types, (select connection_types from public.profiles where id = v_id)),
    p_availability, p_slot, w.starts_at, w.ends_at)
  returning * into v;
  update public.user_preferences set timezone = p_tz where user_id = v_id and timezone <> p_tz;
  perform private.match_and_notify(v.id);
  return private.vibe_json(v);
end $$;

create function public.my_vibes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.vibe_json(v) || jsonb_build_object('match_count', (
      select count(distinct o.user_id) from public.vibe_matches m join public.vibes o on o.id = m.matched_vibe_id
      where m.vibe_id = v.id and o.status = 'active' and o.ends_at > now())) order by v.starts_at, v.created_at), '[]')
  from public.vibes v where v.user_id = auth.uid() and v.status = 'active' and v.ends_at > now()
$$;

create function public.update_vibe(p_vibe uuid, p_availability text default null, p_description text default null, p_visibility text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); v public.vibes;
begin
  update public.vibes set availability = coalesce(p_availability, availability),
    description = case when p_description is null then description else private.clean(p_description) end,
    visibility = coalesce(p_visibility, visibility), updated_at = now()
  where id = p_vibe and user_id = v_id and status = 'active' and ends_at > now() returning * into v;
  if not found then raise exception 'That vibe has already ended'; end if;
  return private.vibe_json(v);
end $$;

create function public.cancel_vibe(p_vibe uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.vibes set status = 'cancelled', updated_at = now() where id = p_vibe and user_id = auth.uid() and status = 'active';
end $$;

-- ---------------------------------------------------------------
-- Discovery
-- ---------------------------------------------------------------
create function private.relationship(p_me uuid, p_other uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_me = p_other then 'self'
    when private.connected(p_me, p_other) then 'connected'
    when exists (select 1 from public.sparks where from_user = p_me and to_user = p_other
      and (status = 'pending' or (status = 'declined' and created_at > now() - interval '30 days'))) then 'spark_sent'
    when exists (select 1 from public.sparks where from_user = p_other and to_user = p_me and status = 'pending') then 'spark_received'
    else 'none' end
$$;

-- People near me with a live or upcoming vibe, best match first.
-- Score = weights over: vibe similarity, distance, shared interests, availability.
-- Returns rounded distances and a coarse map cell (about 1 km), never a position.
create function public.discover_people(
  p_radius_km numeric default null, p_category text default null, p_connection text default null,
  p_when text default 'any', p_available_only boolean default false, p_tz text default 'Europe/London',
  p_limit int default 40, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); my_geog extensions.geography; v_radius numeric; w private.match_weights;
  v_from timestamptz := now(); v_to timestamptz := now() + interval '30 days'; v_out jsonb;
begin
  select geog into my_geog from public.user_locations where user_id = v_id;
  if my_geog is null then return jsonb_build_object('needs_location', true, 'people', '[]'::jsonb); end if;
  select least(greatest(coalesce(p_radius_km, radius_km), 1), 50) into v_radius from public.user_preferences where user_id = v_id;
  select * into w from private.match_weights;
  if p_when = 'now' then v_to := now() + interval '1 second';
  elsif p_when <> 'any' then select starts_at, ends_at into v_from, v_to from private.vibe_window(p_when, p_tz);
  end if;

  with near as (
    select l.user_id, l.geog, extensions.st_distance(l.geog, my_geog) as metres
    from public.user_locations l
    where extensions.st_dwithin(l.geog, my_geog, v_radius * 1000) and l.user_id <> v_id
  ), mine as (
    select * from public.vibes where user_id = v_id and status = 'active' and ends_at > v_from and starts_at < v_to
  ), candidates as (
    select distinct on (v.user_id) v as vibe, n.user_id, n.metres, n.geog, up.show_distance, v.id as vibe_id,
      coalesce(s.sim, 0) as sim, v.starts_at <= now() as live
    from near n
    join public.user_preferences up on up.user_id = n.user_id and up.discoverable
    join public.vibes v on v.user_id = n.user_id and v.status = 'active' and v.moderation = 'visible'
      and v.ends_at > v_from and v.starts_at < v_to
      and (v.visibility = 'nearby' or private.connected(v_id, v.user_id))
      and (p_category is null or v.category = p_category)
      and (p_connection is null or p_connection = any (v.connection_types))
      and (not p_available_only or (v.availability = 'available' and v.starts_at <= now()))
    left join lateral (select max(private.vibe_similarity(m.category, m.title, m.preset_id, v.category, v.title, v.preset_id)) as sim
      from mine m where m.starts_at < v.ends_at and m.ends_at > v.starts_at) s on true
    where private.is_active(n.user_id) and not private.blocked_between(v_id, n.user_id)
      and not exists (select 1 from public.discovery_passes dp where dp.user_id = v_id and dp.passed_id = n.user_id and dp.until > now())
    order by v.user_id, coalesce(s.sim, 0) desc, v.starts_at
  ), scored as (
    select c.*, si.shared, private.is_online(c.user_id) as online,
      round(100 * (w.vibe * c.sim
        + w.proximity * greatest(0, 1 - private.fuzzy_km(c.metres) / v_radius)
        + w.interests * least(cardinality(si.shared) / 3.0, 1)
        + w.availability * case when (c.vibe).availability = 'busy' then 0
            when c.live and (c.vibe).availability = 'available' then 1 when c.live then 0.6 else 0.4 end)
        / (w.vibe + w.proximity + w.interests + w.availability)) as score
    from candidates c
    cross join lateral (select array(select a.interest from public.user_interests a
      join public.user_interests b on b.interest = a.interest and b.user_id = v_id where a.user_id = c.user_id order by 1) as shared) si
  ), page as (
    select * from scored order by score desc, metres, user_id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object('needs_location', false, 'radius_km', v_radius, 'total', (select count(*) from scored),
    'people', coalesce(jsonb_agg(private.person_card(user_id) || jsonb_build_object(
      'vibe', private.vibe_json(vibe), 'score', score, 'same_vibe', sim >= 0.65, 'shared_interests', shared,
      'distance_km', case when show_distance then private.fuzzy_km(metres) end,
      'cell', case when show_distance then jsonb_build_object(
        'lat', round((extensions.st_y(geog::extensions.geometry) / 0.01)::numeric) * 0.01,
        'lng', round((extensions.st_x(geog::extensions.geometry) / 0.01)::numeric) * 0.01) end,
      'bio', (select bio from public.profiles where id = user_id),
      'prompt', (select jsonb_build_object('question', question, 'answer', answer) from public.profile_prompts pp where pp.user_id = page.user_id order by position limit 1),
      'relationship', private.relationship(v_id, user_id)) order by score desc, metres, user_id), '[]'))
  into v_out from page;
  return v_out;
end $$;

create function public.pass_person(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.discovery_passes values (private.me(), p_user, now() + interval '24 hours')
  on conflict (user_id, passed_id) do update set until = excluded.until
$$;
create function public.reset_passes() returns void
language sql security definer set search_path = '' as $$ delete from public.discovery_passes where user_id = auth.uid() $$;

-- How many people nearby are in each category (live vibes only).
create function public.nearby_pulse(p_radius_km numeric default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(category, people), '{}') from (
    select v.category, count(distinct v.user_id) as people
    from public.user_locations me
    join public.user_preferences mp on mp.user_id = me.user_id
    join public.user_locations l on extensions.st_dwithin(l.geog, me.geog, least(coalesce(p_radius_km, mp.radius_km), 50) * 1000) and l.user_id <> me.user_id
    join public.user_preferences up on up.user_id = l.user_id and up.discoverable
    join public.vibes v on v.user_id = l.user_id and v.status = 'active' and v.moderation = 'visible' and v.visibility = 'nearby'
      and v.starts_at <= now() and v.ends_at > now()
    where me.user_id = private.me() and private.is_active(l.user_id) and not private.blocked_between(me.user_id, l.user_id)
    group by v.category) t
$$;

-- Who may open someone's profile: connections, people with a spark or plan between you,
-- and people you could meet in discovery. Everyone else is "not found".
create function private.can_view_profile(p_me uuid, p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me = p_other or (private.is_active(p_other) and not private.blocked_between(p_me, p_other) and (
    private.connected(p_me, p_other)
    or exists (select 1 from public.sparks where status = 'pending' and from_user = p_other and to_user = p_me)
    or exists (select 1 from public.plan_participants a join public.plan_participants b using (plan_id)
      where a.user_id = p_me and b.user_id = p_other and a.status = 'approved' and b.status in ('approved', 'requested'))
    or exists (select 1 from public.vibe_plans pl where pl.host_id = p_other and pl.status = 'scheduled' and pl.moderation = 'visible'
      and (pl.visibility = 'nearby' or exists (select 1 from public.plan_participants x where x.plan_id = pl.id and x.user_id = p_me and x.status in ('invited', 'approved')))
      and exists (select 1 from public.user_locations m where m.user_id = p_me and extensions.st_dwithin(m.geog, pl.geog, 50000)))
    or exists (select 1 from public.user_locations m
      join public.user_locations o on o.user_id = p_other and extensions.st_dwithin(m.geog, o.geog, 50000)
      join public.user_preferences up on up.user_id = p_other and up.discoverable
      join public.vibes v on v.user_id = p_other and v.status = 'active' and v.ends_at > now() and v.visibility = 'nearby' and v.moderation = 'visible'
      where m.user_id = p_me)))
$$;

create function public.get_person(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); v_out jsonb;
begin
  if not private.can_view_profile(v_id, p_user) then raise exception 'This profile is not available' using errcode = 'P0404'; end if;
  select private.person_card(p.id) || jsonb_build_object(
    'bio', p.bio, 'city', p.city, 'pronouns', p.pronouns, 'connection_types', p.connection_types,
    'social_style', p.social_style, 'group_preference', p.group_preference, 'favourite_activities', p.favourite_activities,
    'joined_at', date_trunc('month', p.created_at),
    'interests', coalesce((select jsonb_agg(interest order by interest) from public.user_interests where user_id = p.id), '[]'),
    'shared_interests', coalesce((select jsonb_agg(a.interest order by 1) from public.user_interests a
      join public.user_interests b on b.interest = a.interest and b.user_id = v_id where a.user_id = p.id and p.id <> v_id), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('question', question, 'answer', answer) order by position)
      from public.profile_prompts where user_id = p.id), '[]'),
    'favourite_vibes', coalesce((select jsonb_agg(t.title) from (select title from public.vibes where user_id = p.id
      and visibility = 'nearby' and moderation = 'visible' group by title order by count(*) desc, max(created_at) desc limit 3) t), '[]'),
    'vibes', coalesce((select jsonb_agg(private.vibe_json(v) order by v.starts_at) from public.vibes v where v.user_id = p.id
      and v.status = 'active' and v.ends_at > now() and v.moderation = 'visible'
      and (v.visibility = 'nearby' or private.connected(v_id, p.id))), '[]'),
    'mutual_connections', (select count(*) from (
      select case when user_a = v_id then user_b else user_a end as u from public.connections where v_id in (user_a, user_b)
      intersect select case when user_a = p.id then user_b else user_a end from public.connections where p.id in (user_a, user_b)) m
      where p.id <> v_id),
    'distance_km', (select private.fuzzy_km(extensions.st_distance(a.geog, b.geog)) from public.user_locations a, public.user_locations b
      join public.user_preferences up on up.user_id = b.user_id and up.show_distance
      where a.user_id = v_id and b.user_id = p.id and p.id <> v_id),
    'relationship', private.relationship(v_id, p.id),
    'spark_id', (select id from public.sparks where from_user = p.id and to_user = v_id and status = 'pending'),
    'conversation_id', (select id from public.conversations where closed_at is null
      and direct_key = least(v_id, p.id)::text || ':' || greatest(v_id, p.id)::text))
  into v_out from public.profiles p where p.id = p_user;
  return v_out;
end $$;

-- ---------------------------------------------------------------
-- Notification centre and devices
-- ---------------------------------------------------------------
create function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create function public.unread_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null and type <> 'message'),
    'sparks', (select count(*) from public.sparks s where to_user = auth.uid() and status = 'pending'
      and private.is_active(s.from_user) and not private.blocked_between(s.from_user, auth.uid())),
    'messages', (select count(*) from public.conversation_participants cp join public.conversations c on c.id = cp.conversation_id
      where cp.user_id = auth.uid() and cp.left_at is null and c.closed_at is null
        and exists (select 1 from public.messages m where m.conversation_id = cp.conversation_id
          and m.created_at > cp.last_read_at and m.deleted_at is null and m.sender_id is not null and m.sender_id <> cp.user_id
          and not private.blocked_between(m.sender_id, cp.user_id))))
$$;

create function public.register_device(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me();
begin
  if p_token !~ '^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$' then raise exception 'That push token is not valid'; end if;
  insert into public.device_tokens (token, user_id, platform) values (p_token, v_id, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
create function public.unregister_device(p_token text) returns void
language sql security definer set search_path = '' as $$ delete from public.device_tokens where token = p_token and user_id = auth.uid() $$;

-- For the push-dispatch edge function (service role only). Claims a batch so two runs never send twice.
create function public.claim_push_batch(p_limit int default 200) returns jsonb
language sql security definer set search_path = '' as $$
  with due as (
    select n.id from public.notifications n where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '1 hour'
    order by n.created_at limit least(p_limit, 500) for update skip locked
  ), claimed as (
    update public.notifications n set pushed_at = now() from due where n.id = due.id returning n.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('to', d.token,
    'title', case when up.push_previews then c.title else 'Vibes' end,
    'body', case when up.push_previews then coalesce(c.body, '') else 'Something new is waiting for you' end,
    'data', c.data || jsonb_build_object('type', c.type, 'notification_id', c.id))), '[]')
  from claimed c join public.user_preferences up on up.user_id = c.user_id and up.push_enabled
  join public.device_tokens d on d.user_id = c.user_id
$$;
create function public.drop_device_tokens(p_tokens text[]) returns void
language sql security definer set search_path = '' as $$ delete from public.device_tokens where token = any (p_tokens) $$;
