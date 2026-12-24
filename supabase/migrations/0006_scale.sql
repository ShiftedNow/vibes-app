-- Room to grow: keep every action quick with millions of people, also in the middle of a packed city.
--   * a live vibe carries its own coarse position, so discovery reads one index instead of everyone nearby
--   * alerts to nearby people are sent by background workers, not while someone waits for "publish"
--   * live updates go to one private channel per person, instead of checking every change against every listener
--   * clean-up works in small batches, on indexes

-- ---------------------------------------------------------------
-- Live vibes know where they are (the same ~500 m grid as user_locations)
-- ---------------------------------------------------------------
create extension if not exists btree_gist with schema extensions;
alter table public.vibes add column geog extensions.geography(point, 4326);
update public.vibes v set geog = l.geog from public.user_locations l where l.user_id = v.user_id and v.status = 'active';
create index vibes_near on public.vibes using gist (geog) where status = 'active' and moderation = 'visible';
create index vibes_near_category on public.vibes using gist (category extensions.gist_text_ops, geog) where status = 'active' and moderation = 'visible';

create function private.move_vibes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.vibes set geog = null where user_id = old.user_id and status = 'active';
  else
    update public.vibes set geog = new.geog where user_id = new.user_id and status = 'active' and geog is distinct from new.geog;
  end if;
  return null;
end $$;
create trigger user_locations_move_vibes after insert or update of geog or delete on public.user_locations
  for each row execute function private.move_vibes();

-- ---------------------------------------------------------------
-- Indexes for lookups that had none
-- ---------------------------------------------------------------
create index vibes_user on public.vibes (user_id, created_at desc);
create index vibes_finished on public.vibes (ends_at) where status <> 'active';
create index vibe_presets_created_by on public.vibe_presets (created_by) where created_by is not null;
create index vibes_preset on public.vibes (preset_id);
create index sparks_vibe on public.sparks (vibe_id) where vibe_id is not null;
create index conversation_participants_all on public.conversation_participants (user_id);
create index plan_participants_invited_by on public.plan_participants (invited_by) where invited_by is not null;
create index moderation_actions_report on public.moderation_actions (report_id);
create index moderation_actions_moderator on public.moderation_actions (moderator_id);
create index user_locations_age on public.user_locations (updated_at);
create index notifications_age on public.notifications (created_at);
create index discovery_passes_until on public.discovery_passes (until);
create index profiles_suspended on public.profiles (suspended_until) where status = 'suspended';
create index profiles_name on public.profiles using gin (display_name extensions.gin_trgm_ops);
create index vibe_plans_near on public.vibe_plans using gist (geog) where status = 'scheduled' and moderation = 'visible' and visibility <> 'invite';
drop index public.vibe_plans_geog;
create index vibe_plans_ending on public.vibe_plans (ends_at) where status = 'scheduled';
drop index public.notifications_to_push;
create index notifications_to_push on public.notifications (created_at) where pushed_at is null and read_at is null;

-- Tables that change all day are tidied up sooner than Postgres would by default.
alter table public.vibes set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
alter table public.notifications set (autovacuum_vacuum_scale_factor = 0.02);
alter table public.conversations set (fillfactor = 85, autovacuum_vacuum_scale_factor = 0.02);
alter table public.conversation_participants set (fillfactor = 85, autovacuum_vacuum_scale_factor = 0.02);
-- Short-lived counters need no crash protection.
alter table private.rate_events set unlogged;
create index rate_events_age on private.rate_events (created_at);

-- ---------------------------------------------------------------
-- The closest things to a place, nearest first
-- ---------------------------------------------------------------
-- These walk the index outwards from the place and stop at p_most, so a packed city costs no more than a village.
-- Postgres guesses badly how many rows a distance covers, so sorting everything is ruled out here.
create function private.vibes_near(p_from extensions.geography, p_metres double precision, p_most int, p_category text default null) returns setof public.vibes
language plpgsql stable rows 500 set search_path = '' set enable_sort = off set enable_seqscan = off set enable_bitmapscan = off as $$
begin
  if p_category is null then
    return query select (c.v).* from (select v, v.geog operator(extensions.<->) p_from as metres from public.vibes v
      where v.status = 'active' and v.moderation = 'visible' and v.geog is not null and v.ends_at > now()
      order by v.geog operator(extensions.<->) p_from limit p_most) c where c.metres <= p_metres;
  else
    return query select (c.v).* from (select v, v.geog operator(extensions.<->) p_from as metres from public.vibes v
      where v.status = 'active' and v.moderation = 'visible' and v.geog is not null and v.ends_at > now() and v.category = p_category
      order by v.geog operator(extensions.<->) p_from limit p_most) c where c.metres <= p_metres;
  end if;
end $$;
create function private.people_near(p_from extensions.geography, p_metres double precision, p_most int)
returns table (user_id uuid, metres double precision, updated_at timestamptz)
language sql stable rows 500 set search_path = '' set enable_sort = off set enable_seqscan = off as $$
  select * from (select l.user_id, l.geog operator(extensions.<->) p_from as metres, l.updated_at from public.user_locations l
    order by l.geog operator(extensions.<->) p_from limit p_most) c where c.metres <= p_metres
$$;
create function private.plans_near(p_from extensions.geography, p_metres double precision, p_most int) returns setof public.vibe_plans
language sql stable rows 200 set search_path = '' set enable_sort = off set enable_seqscan = off as $$
  select (c.pl).* from (select pl, pl.geog operator(extensions.<->) p_from as metres from public.vibe_plans pl
    where pl.status = 'scheduled' and pl.moderation = 'visible' and pl.visibility <> 'invite' and pl.ends_at > now()
    order by pl.geog operator(extensions.<->) p_from limit p_most) c where c.metres <= p_metres
$$;

-- ---------------------------------------------------------------
-- Who is online: a small table of its own, written at most once a minute per person
-- ---------------------------------------------------------------
create unlogged table private.presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now()
) with (fillfactor = 70, autovacuum_vacuum_scale_factor = 0.05);
alter table public.profiles drop column last_seen_at;

create or replace function private.is_online(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.presence p join public.user_preferences up on up.user_id = p.user_id
    where p.user_id = p_user and up.show_online and p.seen_at > now() - interval '5 minutes')
$$;
create or replace function public.touch_presence() returns void
language sql security definer set search_path = '' as $$
  insert into private.presence as p (user_id) select id from public.profiles where id = auth.uid()
  on conflict (user_id) do update set seen_at = now() where p.seen_at < now() - interval '1 minute'
$$;

-- ---------------------------------------------------------------
-- Background work
-- ---------------------------------------------------------------
create table private.jobs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('vibe', 'plan')),
  ref uuid not null,
  tries int not null default 0,
  run_at timestamptz not null default now()
) with (autovacuum_vacuum_scale_factor = 0.02);
create index jobs_due on private.jobs (run_at);
revoke all on private.jobs, private.presence from public, anon, authenticated;

-- Records who feels the same. Quick enough to do while publishing, so the count is there at once.
create function private.record_matches(p_vibe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vibes; my_radius numeric; my_discoverable boolean;
begin
  select * into v from public.vibes where id = p_vibe;
  select radius_km, discoverable into my_radius, my_discoverable from public.user_preferences where user_id = v.user_id;
  if v.geog is null or not my_discoverable or v.visibility <> 'nearby' then return; end if;
  insert into public.vibe_matches (vibe_id, matched_vibe_id, similarity)
  select v.id, o.id, o.sim from (
    select c.id, private.vibe_similarity(v.category, v.title, v.preset_id, c.category, c.title, c.preset_id) as sim
    from (select o.id from (select * from private.vibes_near(v.geog, my_radius * 1000, 150, v.category)
          union all select * from private.vibes_near(v.geog, my_radius * 1000, 150)) o
        where o.visibility = 'nearby' and o.user_id <> v.user_id and o.starts_at < v.ends_at and o.ends_at > greatest(v.starts_at, now()) and o.availability <> 'busy'
        group by o.id) near
    join public.vibes c on c.id = near.id
    join public.user_preferences up on up.user_id = c.user_id and up.discoverable and extensions.st_distance(c.geog, v.geog) <= up.radius_km * 1000
    where private.is_active(c.user_id) and not private.blocked_between(c.user_id, v.user_id)) o
  where o.sim >= 0.65
  on conflict do nothing;
  insert into public.vibe_matches (vibe_id, matched_vibe_id, similarity)
  select matched_vibe_id, vibe_id, similarity from public.vibe_matches where vibe_id = v.id on conflict do nothing;
end $$;

-- Tells people about a new vibe. Runs in the background, a moment after it is published.
create function private.announce_vibe(p_vibe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vibes; my_radius numeric; my_discoverable boolean; r record; n int; v_when text;
begin
  select * into v from public.vibes where id = p_vibe;
  if not found or v.status <> 'active' or v.moderation <> 'visible' or v.ends_at <= now() then return; end if;
  select radius_km, discoverable into my_radius, my_discoverable from public.user_preferences where user_id = v.user_id;
  if v.geog is null or not my_discoverable or v.visibility <> 'nearby' then return; end if;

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

  -- People without a matching vibe set, whose interests fit this one: the 200 closest
  if v.availability <> 'busy' then
    for r in
      select l.user_id from private.people_near(v.geog, my_radius * 1000, 3000) l
      join public.user_preferences up on up.user_id = l.user_id
      where l.user_id <> v.user_id and l.metres <= up.radius_km * 1000 and up.discoverable and up.notify_vibes and l.updated_at > now() - interval '14 days'
        and exists (select 1 from public.user_interests ui join public.interests i on i.slug = ui.interest
          where ui.user_id = l.user_id and i.category = v.category)
        and not exists (select 1 from public.vibe_matches m join public.vibes o on o.id = m.matched_vibe_id
          where m.vibe_id = v.id and o.user_id = l.user_id)
        and not exists (select 1 from public.vibes b where b.user_id = l.user_id and b.status = 'active'
          and b.availability = 'busy' and b.starts_at < v.ends_at and b.ends_at > v.starts_at)
      order by l.metres limit 200
    loop
      perform private.notify(r.user_id, 'vibe_match', 'Someone nearby is up for something you like',
        '“' || v.title || '” ' || v_when, jsonb_build_object('vibe_id', v.id, 'category', v.category), v.user_id,
        'interest:' || v.category || ':' || current_date);
    end loop;
  end if;
end $$;

create or replace function public.publish_vibe(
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
    availability, slot, starts_at, ends_at, geog)
  values (v_id, pre.id, coalesce(pre.category, p_category), coalesce(private.clean(p_title), pre.name), private.clean(p_description),
    coalesce(private.clean(p_emoji), pre.emoji), p_energy, p_visibility,
    coalesce(p_connection_types, (select connection_types from public.profiles where id = v_id)),
    p_availability, p_slot, w.starts_at, w.ends_at, (select geog from public.user_locations where user_id = v_id))
  returning * into v;
  update public.user_preferences set timezone = p_tz where user_id = v_id and timezone <> p_tz;
  perform private.record_matches(v.id);
  insert into private.jobs (kind, ref) values ('vibe', v.id);
  return private.vibe_json(v);
end $$;

create or replace function public.discover_people(
  p_radius_km numeric default null, p_category text default null, p_connection text default null,
  p_when text default 'any', p_available_only boolean default false, p_tz text default 'Europe/London',
  p_limit int default 40, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); my_geog extensions.geography; v_radius numeric; w private.match_weights;
  v_from timestamptz := now(); v_to timestamptz := now() + interval '30 days'; v_out jsonb; v_mine text[]; v_cap constant int := 200;
begin
  select geog into my_geog from public.user_locations where user_id = v_id;
  if my_geog is null then return jsonb_build_object('needs_location', true, 'people', '[]'::jsonb); end if;
  select least(greatest(coalesce(p_radius_km, radius_km), 1), 50) into v_radius from public.user_preferences where user_id = v_id;
  select * into w from private.match_weights;
  if p_when = 'now' then v_to := now() + interval '1 second';
  elsif p_when <> 'any' then select starts_at, ends_at into v_from, v_to from private.vibe_window(p_when, p_tz);
  end if;

  select coalesce(array_agg(distinct category), '{}') into v_mine from public.vibes
  where user_id = v_id and status = 'active' and ends_at > v_from and starts_at < v_to;

  -- Rank the closest people, plus the closest who share my kind of vibe. In a packed city that is
  -- plenty to choose from, and the work stays the same however many people live there.
  with near as materialized (
    (select v.id from private.vibes_near(my_geog, v_radius * 1000, 1000, p_category) v
      where v.user_id <> v_id
        and v.ends_at > v_from and v.starts_at < v_to
        and (p_connection is null or p_connection = any (v.connection_types))
        and (not p_available_only or (v.availability = 'available' and v.starts_at <= now()))
      limit v_cap)
    union
    (select v.id from unnest(v_mine) c cross join lateral (select * from private.vibes_near(my_geog, v_radius * 1000, 500, c) n where p_category is null or n.category = p_category) v
      where v.user_id <> v_id
        and v.ends_at > v_from and v.starts_at < v_to
        and (p_connection is null or p_connection = any (v.connection_types))
        and (not p_available_only or (v.availability = 'available' and v.starts_at <= now()))
      limit v_cap / 2)
  ), mine as materialized (
    select * from public.vibes where user_id = v_id and status = 'active' and ends_at > v_from and starts_at < v_to
  ), candidates as (
    select distinct on (v.user_id) v as vibe, v.user_id, extensions.st_distance(v.geog, my_geog) as metres, v.geog, up.show_distance,
      coalesce(s.sim, 0) as sim, v.starts_at <= now() as live
    from near n join public.vibes v on v.id = n.id
    join public.user_preferences up on up.user_id = v.user_id and up.discoverable
    join public.profiles p on p.id = v.user_id and (p.status = 'active' or (p.status = 'suspended' and p.suspended_until <= now()))
    left join lateral (select max(private.vibe_similarity(m.category, m.title, m.preset_id, v.category, v.title, v.preset_id)) as sim
      from mine m where m.starts_at < v.ends_at and m.ends_at > v.starts_at) s on true
    where (v.visibility = 'nearby' or private.connected(v_id, v.user_id))
      and not exists (select 1 from public.user_blocks b where b.blocker_id = v_id and b.blocked_id = v.user_id)
      and not exists (select 1 from public.user_blocks b where b.blocker_id = v.user_id and b.blocked_id = v_id)
      and not exists (select 1 from public.discovery_passes dp where dp.user_id = v_id and dp.passed_id = v.user_id and dp.until > now())
    order by v.user_id, coalesce(s.sim, 0) desc, v.starts_at
  ), scored as (
    select c.*, si.shared,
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
  select jsonb_build_object('needs_location', false, 'radius_km', v_radius, 'total', (select count(*) from scored), 'more', (select count(*) from near) >= v_cap,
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

create or replace function public.nearby_pulse(p_radius_km numeric default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); g extensions.geography; v_radius numeric;
begin
  select l.geog, least(coalesce(p_radius_km, up.radius_km), 50) into g, v_radius
  from public.user_locations l join public.user_preferences up using (user_id) where l.user_id = v_id;
  if g is null then return '{}'; end if;
  return coalesce((select jsonb_object_agg(category, people) from (
    select n.category, count(distinct n.user_id) as people from (
      select v.user_id, v.category from private.vibes_near(g, v_radius * 1000, 1000) v
      where v.visibility = 'nearby' and v.starts_at <= now() and v.user_id <> v_id) n
    join public.user_preferences up on up.user_id = n.user_id and up.discoverable
    join public.profiles p on p.id = n.user_id and (p.status = 'active' or (p.status = 'suspended' and p.suspended_until <= now()))
    where not private.blocked_between(v_id, n.user_id)
    group by n.category) t), '{}');
end $$;

create or replace function public.create_plan(
  p_title text, p_category text, p_starts_at timestamptz, p_ends_at timestamptz, p_area_label text,
  p_description text default null, p_max int default 6, p_approval boolean default true, p_visibility text default 'nearby',
  p_meeting_point text default null, p_meeting_notes text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans; g extensions.geography; v_conv uuid;
begin
  if p_starts_at < now() - interval '5 minutes' then raise exception 'Pick a time in the future'; end if;
  if p_starts_at > now() + interval '90 days' then raise exception 'Plans can be up to 90 days ahead'; end if;
  if p_ends_at <= p_starts_at then raise exception 'The plan has to end after it starts'; end if;
  if not exists (select 1 from public.vibe_categories where slug = p_category and is_active) then raise exception 'Pick a category'; end if;
  if private.clean(p_area_label) is null then raise exception 'Add an area, such as a neighbourhood'; end if;
  if p_lat is not null and p_lng is not null then g := private.approximate(p_lat, p_lng);
  else select geog into g from public.user_locations where user_id = v_id; end if;
  if g is null then raise exception 'Set your location first, so nearby people can find this plan'; end if;
  perform private.rate_limit(v_id, 'create_plan', 6, interval '24 hours', 'You have created 6 plans today. More tomorrow.');

  insert into public.vibe_plans (host_id, title, description, category, starts_at, ends_at, area_label, geog, max_participants, approval_required, visibility)
  values (v_id, btrim(p_title), private.clean(p_description), p_category, p_starts_at, p_ends_at, btrim(p_area_label), g, p_max, p_approval, p_visibility)
  returning * into p;
  insert into public.plan_private_details values (p.id, private.clean(p_meeting_point), private.clean(p_meeting_notes));
  insert into public.plan_participants (plan_id, user_id, role, status) values (p.id, v_id, 'host', 'approved');
  insert into public.conversations (kind, plan_id) values ('plan', p.id) returning id into v_conv;
  insert into public.conversation_participants (conversation_id, user_id) values (v_conv, v_id);
  perform private.system_message(v_conv, 'This is the group chat for your plan. People you approve join here.');

  if p.visibility = 'nearby' then insert into private.jobs (kind, ref) values ('plan', p.id); end if;
  return public.get_plan(p.id);
end $$;

create or replace function public.browse_plans(p_radius_km numeric default null, p_category text default null, p_when text default 'any',
  p_tz text default 'Europe/London', p_limit int default 40) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); g extensions.geography; v_radius numeric; v_from timestamptz := now(); v_to timestamptz := now() + interval '90 days';
begin
  select geog into g from public.user_locations where user_id = v_id;
  if g is null then return jsonb_build_object('needs_location', true, 'plans', '[]'::jsonb); end if;
  -- Plans are worth travelling a little further for than a spontaneous vibe.
  select least(coalesce(p_radius_km, greatest(radius_km, 10)), 50) into v_radius from public.user_preferences where user_id = v_id;
  if p_when <> 'any' then select starts_at, ends_at into v_from, v_to from private.vibe_window(p_when, p_tz); end if;
  return jsonb_build_object('needs_location', false, 'radius_km', v_radius, 'plans', coalesce((
    select jsonb_agg(private.plan_json(t.pl, v_id) order by (t.pl).starts_at) from (
      select c.pl from (select pl from private.plans_near(g, v_radius * 1000, 1000) pl
        where pl.starts_at < v_to and pl.ends_at > v_from and (p_category is null or pl.category = p_category)
      order by pl.starts_at limit 20 + least(p_limit, 100)) c
      where private.can_view_plan(c.pl, v_id) order by (c.pl).starts_at limit least(p_limit, 100)) t), '[]'));
end $$;

create or replace function public.local_feed() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); g extensions.geography; v_radius numeric;
begin
  select l.geog, greatest(up.radius_km, 5) into g, v_radius from public.user_locations l join public.user_preferences up using (user_id) where l.user_id = v_id;
  if g is null then return '[]'; end if;
  return coalesce((with soon as materialized (
    -- The next plans near you. Everything below picks from these, so a busy city costs the same as a quiet one.
    select pl.id from private.plans_near(g, v_radius * 1000, 60) pl where pl.starts_at > now() and pl.host_id <> v_id
  ), close as materialized (
    select v.id from private.vibes_near(g, v_radius * 1000, 100) v where v.visibility = 'nearby' and v.user_id <> v_id
  ) select jsonb_agg(item order by at desc) from (
    (select pl.created_at as at, jsonb_build_object('kind', 'plan', 'at', pl.created_at, 'plan', private.plan_json(pl, v_id)) as item
      from soon join public.vibe_plans pl on pl.id = soon.id
      where private.can_view_plan(pl, v_id)
        -- A plan people joined today is listed once, below
        and not (pl.visibility = 'nearby' and exists (select 1 from public.plan_participants x where x.plan_id = pl.id
          and x.role = 'guest' and x.status = 'approved' and x.updated_at > now() - interval '24 hours'))
      order by pl.created_at desc limit 8)
    union all
    (select x.at, jsonb_build_object('kind', 'joined', 'at', x.at, 'count', x.n, 'plan', private.plan_json(pl, v_id))
      from soon join public.vibe_plans pl on pl.id = soon.id
      cross join lateral (select max(updated_at) as at, count(*) as n from public.plan_participants
        where plan_id = pl.id and role = 'guest' and status = 'approved' and updated_at > now() - interval '24 hours') x
      where x.n > 0 and pl.visibility = 'nearby' and private.can_view_plan(pl, v_id)
      order by x.at desc limit 4)
    union all
    (select v.created_at, jsonb_build_object('kind', 'vibe', 'at', v.created_at, 'vibe', private.vibe_json(v), 'person', private.person_card(v.user_id),
        'distance_km', case when up.show_distance then private.fuzzy_km(extensions.st_distance(v.geog, g)) end, 'relationship', private.relationship(v_id, v.user_id))
      from close join public.vibes v on v.id = close.id join public.user_preferences up on up.user_id = v.user_id and up.discoverable
      where private.is_active(v.user_id) and not private.blocked_between(v_id, v.user_id)
      order by v.created_at desc limit 10)) t), '[]');
end $$;

create or replace function public.invite_suggestions(p_plan uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans;
begin
  select * into p from public.vibe_plans where id = p_plan and host_id = v_id;
  if not found then raise exception 'Only the host can do that' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(private.person_card(u) || jsonb_build_object('connected', con, 'fits', fits) order by con desc, fits desc) from (
    select l.id as u, private.connected(v_id, l.id) as con,
      (exists (select 1 from public.user_interests ui join public.interests i on i.slug = ui.interest where ui.user_id = l.id and i.category = p.category)
        or exists (select 1 from public.vibes v where v.user_id = l.id and v.status = 'active' and v.ends_at > now() and v.category = p.category and v.visibility = 'nearby')) as fits
    from public.profiles l
    where l.id in (select case when user_a = v_id then user_b else user_a end from public.connections where v_id in (user_a, user_b)
        union (select ul.user_id from private.people_near(p.geog, 10000, 400) ul join public.user_preferences up on up.user_id = ul.user_id and up.discoverable))
      and l.id <> v_id and private.can_view_profile(v_id, l.id)
      and not exists (select 1 from public.plan_participants x where x.plan_id = p.id and x.user_id = l.id)
    limit 200) t where con or fits), '[]');
end $$;

create or replace function public.my_conversations(p_conversation uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row order by last_at desc), '[]') from (
    select c.last_message_at as last_at, jsonb_build_object(
      'id', c.id, 'kind', c.kind, 'last_message_at', c.last_message_at, 'muted', me.muted,
      'can_send', c.closed_at is null and (c.kind = 'plan' or private.is_active(o.user_id)),
      'person', case when c.kind = 'direct' then private.person_card(o.user_id) end,
      'their_last_read_at', o.last_read_at,
      'vibe', case when c.kind = 'direct' then (select private.vibe_json(v) from public.vibes v where v.user_id = o.user_id and v.status = 'active'
        and v.ends_at > now() and v.moderation = 'visible' order by v.starts_at limit 1) end,
      'plan', (select jsonb_build_object('id', p.id, 'title', p.title, 'category', p.category, 'starts_at', p.starts_at, 'status', p.status,
        'color1', cat.color1, 'color2', cat.color2, 'emoji', cat.emoji,
        'going', (select count(*) from public.plan_participants pp where pp.plan_id = p.id and pp.status = 'approved'))
        from public.vibe_plans p join public.vibe_categories cat on cat.slug = p.category where p.id = c.plan_id),
      'last_message', (select jsonb_build_object('body', m.body, 'sender_id', m.sender_id, 'created_at', m.created_at,
          'sender_name', (select display_name from public.profiles where id = m.sender_id))
        from public.messages m where m.conversation_id = c.id and m.deleted_at is null
          and (m.sender_id is null or not private.blocked_between(m.sender_id, me.user_id)) order by m.created_at desc limit 1),
      'unread', (select count(*) from (select 1 from public.messages m where m.conversation_id = c.id and m.deleted_at is null
        and m.created_at > me.last_read_at and m.sender_id is not null and m.sender_id <> me.user_id
        and not private.blocked_between(m.sender_id, me.user_id) limit 100) few),
      'members', case when c.kind = 'plan' then (select jsonb_object_agg(cp.user_id, private.person_card(cp.user_id))
        from public.conversation_participants cp where cp.conversation_id = c.id and not private.blocked_between(cp.user_id, me.user_id)) end) as row
    from public.conversation_participants me
    join public.conversations c on c.id = me.conversation_id
    left join public.conversation_participants o on c.kind = 'direct' and o.conversation_id = c.id and o.user_id <> me.user_id
    where me.user_id = auth.uid() and me.left_at is null and (p_conversation is null or c.id = p_conversation)
      and not (c.kind = 'direct' and private.blocked_between(o.user_id, me.user_id))
    order by c.last_message_at desc limit 100) t
$$;

create or replace function public.unread_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(*) from (select 1 from public.notifications where user_id = auth.uid() and read_at is null and type <> 'message' limit 100) few),
    'sparks', (select count(*) from public.sparks s where to_user = auth.uid() and status = 'pending'
      and private.is_active(s.from_user) and not private.blocked_between(s.from_user, auth.uid())),
    'messages', (select count(*) from public.conversation_participants cp join public.conversations c on c.id = cp.conversation_id
      where cp.user_id = auth.uid() and cp.left_at is null and c.closed_at is null
        and exists (select 1 from public.messages m where m.conversation_id = cp.conversation_id
          and m.created_at > cp.last_read_at and m.deleted_at is null and m.sender_id is not null and m.sender_id <> cp.user_id
          and not private.blocked_between(m.sender_id, cp.user_id))))
$$;

create or replace function public.my_sparks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'received', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'message', s.message, 'created_at', s.created_at,
        'person', private.person_card(s.from_user), 'vibe', (select private.vibe_json(v) from public.vibes v where v.id = s.vibe_id)) order by s.created_at desc)
      from public.sparks s where s.to_user = auth.uid() and s.status = 'pending' and private.is_active(s.from_user)
        and not private.blocked_between(s.from_user, s.to_user)), '[]'),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'message', s.message, 'created_at', s.created_at,
        'person', private.person_card(s.to_user)) order by s.created_at desc)
      from public.sparks s where s.from_user = auth.uid() and private.is_active(s.to_user)
        and (s.status = 'pending' or (s.status = 'declined' and s.created_at > now() - interval '30 days'))
        and not private.blocked_between(s.from_user, s.to_user)), '[]'),
    'connections', coalesce((select jsonb_agg(private.person_card(u) || jsonb_build_object('since', t.created_at, 'conversation_id',
        (select id from public.conversations where direct_key = least(u, auth.uid())::text || ':' || greatest(u, auth.uid())::text)) order by t.created_at desc)
      from (select case when user_a = auth.uid() then user_b else user_a end as u, created_at from public.connections
        where auth.uid() in (user_a, user_b) order by created_at desc limit 500) t where private.is_active(u)), '[]'))
$$;

create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := auth.uid();
begin
  if v_id is null then raise exception 'Please sign in first' using errcode = '28000'; end if;
  return jsonb_build_object('exported_at', now(), 'profile', public.my_profile(),
    'email', (select email from auth.users where id = v_id),
    'preferences', (select to_jsonb(x) from public.user_preferences x where user_id = v_id),
    'vibes', (select coalesce(jsonb_agg(to_jsonb(x) - 'geog' order by created_at), '[]') from public.vibes x where user_id = v_id),
    'plans_hosted', (select coalesce(jsonb_agg(to_jsonb(x) - '{geog,reminded_day,reminded_soon}'::text[] order by created_at), '[]') from public.vibe_plans x where host_id = v_id),
    'plans_joined', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.title, 'starts_at', p.starts_at, 'status', x.status)), '[]')
      from public.plan_participants x join public.vibe_plans p on p.id = x.plan_id where x.user_id = v_id and x.role = 'guest'),
    'sparks_sent', (select coalesce(jsonb_agg(jsonb_build_object('message', message, 'created_at', created_at)), '[]') from public.sparks where from_user = v_id),
    'connections', (select count(*) from public.connections where v_id in (user_a, user_b)),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'created_at', created_at) order by created_at), '[]') from public.messages where sender_id = v_id),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'created_at', created_at)), '[]') from public.notifications where user_id = v_id),
    'blocks', (select count(*) from public.user_blocks where blocker_id = v_id),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('type', target_type, 'reason', reason, 'details', details, 'created_at', created_at)), '[]') from public.user_reports where reporter_id = v_id));
end $$;
create function private.announce_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.vibe_plans; r record;
begin
  select * into p from public.vibe_plans where id = p_plan;
  if not found or p.status <> 'scheduled' or p.moderation <> 'visible' or p.visibility <> 'nearby' then return; end if;
  for r in
    select l.user_id from private.people_near(p.geog, 50000, 5000) l
    join public.user_preferences up on up.user_id = l.user_id
    where l.user_id <> p.host_id and l.metres <= up.radius_km * 1000 and up.discoverable and up.notify_plans and l.updated_at > now() - interval '14 days'
      and (exists (select 1 from public.user_interests ui join public.interests i on i.slug = ui.interest where ui.user_id = l.user_id and i.category = p.category)
        or exists (select 1 from public.vibes v where v.user_id = l.user_id and v.status = 'active' and v.ends_at > now()
          and private.vibe_similarity(v.category, v.title, v.preset_id, p.category, p.title, null) >= 0.65))
      and not exists (select 1 from public.vibes b where b.user_id = l.user_id and b.status = 'active' and b.availability = 'busy'
        and b.starts_at < p.ends_at and b.ends_at > p.starts_at)
    order by l.metres limit 200
  loop
    perform private.notify(r.user_id, 'plan_nearby', 'New plan near you: ' || p.title, private.plan_when(p, r.user_id) || ' · ' || p.area_label,
      jsonb_build_object('plan_id', p.id), p.host_id, 'plan:' || p.id);
  end loop;
end $$;

-- Does one waiting job. Several workers can run at once: each takes a different one.
-- A job that fails is tried again a little later, five times at most.
create function private.do_job() returns boolean
language plpgsql security definer set search_path = '' as $$
declare j private.jobs;
begin
  select * into j from private.jobs where run_at <= now() order by run_at limit 1 for update skip locked;
  if not found then return false; end if;
  begin
    if j.kind = 'vibe' then perform private.announce_vibe(j.ref); else perform private.announce_plan(j.ref); end if;
    delete from private.jobs where id = j.id;
  exception when others then
    raise warning 'Job % (%) failed: %', j.id, j.kind, sqlerrm;
    if j.tries >= 4 then delete from private.jobs where id = j.id;
    else update private.jobs set tries = tries + 1, run_at = now() + (j.tries + 1) * interval '30 seconds' where id = j.id; end if;
  end;
  return true;
end $$;

-- Keeps going until the queue is empty, saving after every job, for up to 50 seconds.
create procedure private.work() language plpgsql as $$
declare v_until timestamptz := clock_timestamp() + interval '50 seconds'; v_more boolean := true;
begin
  while v_more and clock_timestamp() < v_until loop
    v_more := private.do_job();
    commit;
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Live updates: one private channel per person, "user:<id>"
-- ---------------------------------------------------------------
-- The database addresses each update to the people it is for. Nothing is checked against everyone who is listening.
alter publication supabase_realtime drop table public.messages, public.conversation_participants, public.notifications;

create function private.tell(p_user uuid, p_event text, p_payload jsonb) returns void
language sql security definer set search_path = '' as $$ select realtime.send(p_payload, p_event, 'user:' || p_user, true) $$;

create or replace function private.can_use_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic !~ '^conversation:[0-9a-f-]{36}$' then return false; end if;
  return private.in_conversation(substr(p_topic, 14)::uuid, auth.uid());
end $$;
-- Listening only: nobody can send into someone's channel, not even their own.
create policy "vibes: listen to own updates" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'user:' || (select auth.uid()));

create function private.message_sent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tell(cp.user_id, 'message', to_jsonb(new) - 'deleted_at') from public.conversation_participants cp
  where cp.conversation_id = new.conversation_id and cp.left_at is null
    and (new.sender_id is null or not private.blocked_between(new.sender_id, cp.user_id));
  return null;
end $$;
create trigger messages_live after insert on public.messages for each row execute function private.message_sent();

create function private.notification_made() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tell(new.user_id, 'notification', to_jsonb(new) - 'dedupe_key');
  return null;
end $$;
create trigger notifications_live after insert or update of created_at on public.notifications for each row execute function private.notification_made();

create or replace function public.mark_conversation_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid(); v_at timestamptz := clock_timestamp(); v_other uuid;
begin
  update public.conversation_participants set last_read_at = v_at
  where conversation_id = p_conversation and user_id = v_id and left_at is null;
  if not found then return; end if;
  update public.notifications set read_at = now()
  where user_id = v_id and dedupe_key = 'chat:' || p_conversation and read_at is null;
  -- "Seen" is shown in one-to-one chats only
  select cp.user_id into v_other from public.conversation_participants cp join public.conversations c on c.id = cp.conversation_id and c.kind = 'direct'
  where cp.conversation_id = p_conversation and cp.user_id <> v_id and cp.left_at is null;
  if v_other is not null and not private.blocked_between(v_id, v_other) then
    perform private.tell(v_other, 'read', jsonb_build_object('conversation_id', p_conversation, 'user_id', v_id, 'last_read_at', v_at));
  end if;
end $$;

-- ---------------------------------------------------------------
-- Housekeeping
-- ---------------------------------------------------------------
alter table public.vibe_plans add column reminded_day timestamptz, add column reminded_soon timestamptz;

-- Every minute: what people notice.
create or replace function private.maintenance() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.vibes set status = 'expired', updated_at = now(), geog = null
  where id in (select id from public.vibes where status = 'active' and ends_at <= now() order by ends_at limit 20000 for update skip locked);
  update public.vibe_plans set status = 'completed', updated_at = now()
  where id in (select id from public.vibe_plans where status = 'scheduled' and ends_at <= now() order by ends_at limit 5000 for update skip locked);
  update public.profiles set status = 'active', suspended_until = null where status = 'suspended' and suspended_until <= now();
  -- Reminders, once each: the day before, and two hours before
  for r in
    with due as (
      select id, starts_at <= now() + interval '2 hours' as soon from public.vibe_plans
      where status = 'scheduled' and moderation = 'visible' and starts_at > now()
        and ((starts_at <= now() + interval '2 hours' and reminded_soon is null)
          or (starts_at between now() + interval '23 hours' and now() + interval '24 hours' and created_at < now() - interval '1 hour' and reminded_day is null))
      order by starts_at limit 1000 for update skip locked
    ), marked as (
      update public.vibe_plans pl set reminded_soon = case when due.soon then now() else pl.reminded_soon end, reminded_day = coalesce(pl.reminded_day, now())
      from due where pl.id = due.id returning pl, due.soon
    )
    select (m.pl).*, m.soon, x.user_id, private.plan_when(m.pl, x.user_id) as at_text
    from marked m join public.plan_participants x on x.plan_id = (m.pl).id and x.status = 'approved'
  loop
    perform private.notify(r.user_id, 'plan_reminder', case when r.soon then 'Starting soon: ' else 'Tomorrow: ' end || r.title,
      r.at_text || ' · ' || r.area_label, jsonb_build_object('plan_id', r.id), null, 'reminder:' || case when r.soon then 'soon' else 'day' end || ':' || r.id);
  end loop;
end $$;

-- Every five minutes: forget what is no longer needed, a batch at a time.
create function private.tidy() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.rate_events where ctid = any (array(select ctid from private.rate_events where created_at < now() - interval '2 days' order by created_at limit 100000));
  delete from public.discovery_passes where ctid = any (array(select ctid from public.discovery_passes where until <= now() order by until limit 50000));
  delete from public.user_locations where user_id = any (array(select user_id from public.user_locations where updated_at < now() - interval '30 days' order by updated_at limit 20000));
  delete from public.notifications where id = any (array(select id from public.notifications where created_at < now() - interval '90 days' order by created_at limit 50000));
  delete from public.vibes where id = any (array(select id from public.vibes where status <> 'active' and ends_at < now() - interval '90 days' order by ends_at limit 20000));
  delete from cron.job_run_details where end_time < now() - interval '1 day';
end $$;

-- ---------------------------------------------------------------
-- Push: only queue what can be delivered, and use more senders when more is waiting
-- ---------------------------------------------------------------
create or replace function private.notify(p_user uuid, p_type text, p_title text, p_body text, p_data jsonb, p_actor uuid, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
declare pref public.user_preferences; v_pushed timestamptz;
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
  -- Nothing to push to: skip the queue
  if not (pref.push_enabled and exists (select 1 from public.device_tokens where user_id = p_user)) then v_pushed := now(); end if;
  if p_type = 'message' then
    -- One line per conversation: a new message refreshes it instead of stacking up.
    insert into public.notifications (user_id, type, title, body, data, actor_id, dedupe_key, pushed_at)
    values (p_user, p_type, p_title, p_body, p_data, p_actor, p_dedupe, v_pushed)
    on conflict (user_id, dedupe_key) do update set title = excluded.title, body = excluded.body, data = excluded.data,
      actor_id = excluded.actor_id, read_at = null, pushed_at = excluded.pushed_at, created_at = now();
  else
    insert into public.notifications (user_id, type, title, body, data, actor_id, dedupe_key, pushed_at)
    values (p_user, p_type, p_title, p_body, p_data, p_actor, p_dedupe, v_pushed)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end $$;

create or replace function private.dispatch_push() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text; v_waiting int;
begin
  select count(*) into v_waiting from (select 1 from public.notifications
    where pushed_at is null and read_at is null and created_at > now() - interval '1 hour' limit 20000) w;
  if v_waiting = 0 then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'vibes_push_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'vibes_push_secret';
  if v_url is null or v_secret is null then return; end if;
  for i in 1 .. least(4, 1 + v_waiting / 5000) loop
    perform net.http_post(url := v_url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), body := '{}'::jsonb, timeout_milliseconds := 30000);
  end loop;
end $$;

select cron.schedule('vibes-tidy', '*/5 * * * *', 'select private.tidy()');
select cron.schedule('vibes-work-' || n, '2 seconds', 'call private.work()') from generate_series(1, 3) n;

-- Same doors as before: helpers stay private.
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on all procedures in schema private from public, anon, authenticated;
grant execute on function private.in_conversation(uuid, uuid), private.blocked_between(uuid, uuid), private.can_use_topic(text) to authenticated;
drop function private.match_and_notify(uuid);
