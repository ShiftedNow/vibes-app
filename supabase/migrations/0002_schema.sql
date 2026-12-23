-- Vibes platform schema.
-- Stage 1 (0001) kept one "current vibe" per person with latitude/longitude columns.
-- This migration turns it into the full platform:
--   * vibe_families  -> vibe_categories      (renamed, data kept)
--   * vibes          -> vibe_presets         (renamed, data kept)
--   * current_vibes  -> vibes                (rebuilt: rows only ever lived up to 72 hours)
--   * locations move to their own table that no client can read, as PostGIS geography
--
-- Security model, used everywhere below:
--   * every table has Row Level Security on and starts with NO client privileges
--   * clients read and write through security definer functions that check who is asking
--   * helpers live in the "private" schema, which the API does not expose

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------
-- Clear stage 1 pieces that are replaced
-- ---------------------------------------------------------------
drop function if exists public.create_vibe(text, text, text, text);
drop function if exists public.set_my_vibe(uuid, text, int, text, int, double precision, double precision);
drop function if exists public.people_near_me(double precision);
drop function if exists public.vibe_counts();
drop function if exists public.km_between(double precision, double precision, double precision, double precision);
drop table if exists public.current_vibes;
drop view if exists public.public_profiles;

alter table public.vibe_families rename to vibe_categories;
alter table public.vibes rename to vibe_presets;
alter table public.vibe_presets rename column family to category;
alter index public.vibes_name_unique rename to vibe_presets_name_unique;

-- ---------------------------------------------------------------
-- Categories, presets, interests
-- ---------------------------------------------------------------
alter table public.vibe_categories
  add column emoji text not null default '✨',
  add column is_active boolean not null default true;

alter table public.vibe_presets
  add column emoji text,
  add column is_active boolean not null default true,
  add column is_featured boolean not null default false,
  add column sort int not null default 100;
create index vibe_presets_category on public.vibe_presets (category);

-- How close two different categories are, for "similar vibe" matching.
create table public.vibe_category_relations (
  category text not null references public.vibe_categories (slug) on delete cascade,
  related text not null references public.vibe_categories (slug) on delete cascade,
  weight numeric(3,2) not null check (weight > 0 and weight < 1),
  primary key (category, related),
  check (category <> related)
);

create table public.interests (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  emoji text not null,
  category text not null references public.vibe_categories (slug),
  sort int not null default 100
);
create index interests_category on public.interests (category);

-- ---------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------
drop policy "profiles: insert own" on public.profiles;
drop policy "profiles: update own" on public.profiles;

alter table public.profiles rename column neighbourhood to city;
alter table public.profiles drop constraint if exists profiles_open_to_check;
alter table public.profiles drop column open_to;
alter table public.profiles
  add column gender text check (char_length(gender) <= 40),
  add column pronouns text check (char_length(pronouns) <= 30),
  add column connection_types text[] not null default '{friends,activities,networking,social}'
    check (connection_types <@ '{friends,activities,networking,social}'::text[] and cardinality(connection_types) >= 1),
  add column social_style text check (social_style in ('introvert', 'ambivert', 'extrovert')),
  add column group_preference text check (group_preference in ('one_to_one', 'small_group', 'big_group', 'any')),
  add column favourite_activities text[] not null default '{}' check (cardinality(favourite_activities) <= 8),
  add column verification text not null default 'none' check (verification in ('none', 'verified')),
  add column role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  add column status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  add column suspended_until timestamptz,
  add column is_demo boolean not null default false,
  add column last_seen_at timestamptz not null default now();

create table public.profile_prompts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  position int not null check (position between 1 and 3),
  question text not null check (char_length(question) between 3 and 80),
  answer text not null check (char_length(answer) between 1 and 160),
  primary key (user_id, position)
);

create table public.user_interests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  interest text not null references public.interests (slug) on delete cascade,
  primary key (user_id, interest)
);
create index user_interests_interest on public.user_interests (interest);

create table public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  discoverable boolean not null default true,
  show_online boolean not null default true,
  show_distance boolean not null default true,
  radius_km numeric(4,1) not null default 3 check (radius_km between 1 and 50),
  notify_vibes boolean not null default true,
  notify_plans boolean not null default true,
  notify_plan_updates boolean not null default true,
  notify_sparks boolean not null default true,
  notify_messages boolean not null default true,
  push_enabled boolean not null default true,
  -- Off means a push only says "Something new on Vibes", never who or what.
  push_previews boolean not null default true,
  timezone text not null default 'Europe/London',
  updated_at timestamptz not null default now()
);
insert into public.user_preferences (user_id) select id from public.profiles on conflict do nothing;

-- Where someone roughly is. Snapped to a ~500 m grid BEFORE it is stored, so an
-- exact position never reaches the disk. No client role can read this table.
create table public.user_locations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  geog extensions.geography(point, 4326) not null,
  area_label text check (char_length(area_label) <= 60),
  updated_at timestamptz not null default now()
);
create index user_locations_geog on public.user_locations using gist (geog);

-- ---------------------------------------------------------------
-- Vibes: what someone feels like, and when
-- ---------------------------------------------------------------
create table public.vibes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  preset_id uuid references public.vibe_presets (id) on delete set null,
  category text not null references public.vibe_categories (slug),
  title text not null check (char_length(title) between 2 and 60),
  description text check (char_length(description) <= 200),
  emoji text check (char_length(emoji) <= 12),
  energy int not null default 50 check (energy between 0 and 100),
  visibility text not null default 'nearby' check (visibility in ('nearby', 'connections')),
  connection_types text[] not null default '{friends,activities,networking,social}'
    check (connection_types <@ '{friends,activities,networking,social}'::text[] and cardinality(connection_types) >= 1),
  availability text not null default 'available' check (availability in ('available', 'maybe', 'busy')),
  slot text not null check (slot in ('hour', 'tonight', 'tomorrow', 'weekend', 'custom')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'replaced', 'cancelled', 'expired')),
  moderation text not null default 'visible' check (moderation in ('visible', 'under_review', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '5 days')
);
-- One live vibe per time slot: you can hold one for tonight and another for the weekend.
create unique index vibes_one_per_slot on public.vibes (user_id, slot) where status = 'active';
create index vibes_live on public.vibes (ends_at, category) where status = 'active' and moderation = 'visible';

create table public.vibe_matches (
  vibe_id uuid not null references public.vibes (id) on delete cascade,
  matched_vibe_id uuid not null references public.vibes (id) on delete cascade,
  similarity numeric(3,2) not null,
  created_at timestamptz not null default now(),
  primary key (vibe_id, matched_vibe_id)
);
create index vibe_matches_matched on public.vibe_matches (matched_vibe_id);

-- "Not now" in discovery: hides someone for a day.
create table public.discovery_passes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  passed_id uuid not null references public.profiles (id) on delete cascade,
  until timestamptz not null,
  primary key (user_id, passed_id)
);
create index discovery_passes_passed on public.discovery_passes (passed_id);

-- ---------------------------------------------------------------
-- Sparks and connections
-- ---------------------------------------------------------------
create table public.sparks (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  vibe_id uuid references public.vibes (id) on delete set null,
  message text check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
-- Only one open spark between two people, whichever way it goes.
create unique index sparks_one_open on public.sparks (least(from_user, to_user), greatest(from_user, to_user)) where status = 'pending';
create index sparks_to on public.sparks (to_user, status, created_at desc);
create index sparks_from on public.sparks (from_user, created_at desc);

create table public.connections (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index connections_b on public.connections (user_b);

-- ---------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------
create table public.vibe_plans (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 1000),
  category text not null references public.vibe_categories (slug),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Public, approximate place. The exact one is in plan_private_details.
  area_label text not null check (char_length(area_label) between 2 and 60),
  geog extensions.geography(point, 4326) not null,
  max_participants int not null default 6 check (max_participants between 2 and 50),
  approval_required boolean not null default true,
  visibility text not null default 'nearby' check (visibility in ('nearby', 'connections', 'invite')),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'completed')),
  cancel_reason text check (char_length(cancel_reason) <= 200),
  moderation text not null default 'visible' check (moderation in ('visible', 'under_review', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '4 days')
);
create index vibe_plans_geog on public.vibe_plans using gist (geog);
create index vibe_plans_upcoming on public.vibe_plans (starts_at) where status = 'scheduled';
create index vibe_plans_host on public.vibe_plans (host_id);

create table public.plan_private_details (
  plan_id uuid primary key references public.vibe_plans (id) on delete cascade,
  meeting_point text check (char_length(meeting_point) <= 200),
  meeting_notes text check (char_length(meeting_notes) <= 500)
);

create table public.plan_participants (
  plan_id uuid not null references public.vibe_plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'guest' check (role in ('host', 'guest')),
  status text not null check (status in ('invited', 'requested', 'approved', 'declined', 'left', 'removed')),
  note text check (char_length(note) <= 200),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
create index plan_participants_user on public.plan_participants (user_id, status);

create table public.plan_interest (
  plan_id uuid not null references public.vibe_plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
create index plan_interest_user on public.plan_interest (user_id);

-- ---------------------------------------------------------------
-- Conversations and messages
-- ---------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'plan')),
  plan_id uuid unique references public.vibe_plans (id) on delete cascade,
  direct_key text unique, -- "<smaller user id>:<larger user id>"
  closed_at timestamptz,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check ((kind = 'plan') = (plan_id is not null)),
  check ((kind = 'direct') = (direct_key is not null))
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  last_read_at timestamptz not null default now(),
  muted boolean not null default false,
  primary key (conversation_id, user_id)
);
create index conversation_participants_user on public.conversation_participants (user_id) where left_at is null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete cascade, -- null: written by Vibes itself
  body text not null check (char_length(body) between 1 and 2000),
  client_id uuid, -- set by the sender's app, so a retry never posts twice
  created_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz
);
create index messages_page on public.messages (conversation_id, created_at desc, id desc);
create index messages_sender on public.messages (sender_id);
create unique index messages_client_id on public.messages (sender_id, client_id) where client_id is not null;

-- ---------------------------------------------------------------
-- Notifications and devices
-- ---------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'vibe_match', 'plan_nearby', 'plan_request', 'plan_approved', 'plan_declined', 'plan_invite', 'plan_joined',
    'plan_updated', 'plan_cancelled', 'plan_reminder', 'plan_interest', 'spark_received', 'spark_accepted', 'message', 'safety')),
  title text not null,
  body text,
  data jsonb not null default '{}',
  actor_id uuid references public.profiles (id) on delete cascade,
  dedupe_key text not null,
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_list on public.notifications (user_id, created_at desc);
create index notifications_unread on public.notifications (user_id) where read_at is null;
create index notifications_to_push on public.notifications (created_at) where pushed_at is null;
create index notifications_actor on public.notifications (actor_id);

create table public.device_tokens (
  token text primary key check (char_length(token) <= 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index device_tokens_user on public.device_tokens (user_id);

-- ---------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------
create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked on public.user_blocks (blocked_id);

create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('user', 'vibe', 'plan', 'message')),
  target_id uuid not null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('harassment', 'spam', 'fake', 'underage', 'unsafe', 'inappropriate', 'other')),
  details text check (char_length(details) <= 1000),
  snapshot jsonb not null default '{}', -- what the content said when it was reported
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_type, target_id)
);
create index user_reports_queue on public.user_reports (status, created_at);
create index user_reports_user on public.user_reports (reported_user_id);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.user_reports (id) on delete set null,
  moderator_id uuid references public.profiles (id) on delete set null,
  target_user_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('dismiss', 'warn', 'remove_content', 'restore_content', 'suspend', 'ban', 'reinstate', 'verify', 'unverify')),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index moderation_actions_target on public.moderation_actions (target_user_id, created_at desc);

create table private.rate_events (
  user_id uuid not null,
  action text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index rate_events_lookup on private.rate_events (user_id, action, created_at);

-- Weights for ranking people. One row, so ranking can be tuned without a release.
create table private.match_weights (
  only_row boolean primary key default true check (only_row),
  vibe numeric not null default 0.45,
  proximity numeric not null default 0.20,
  interests numeric not null default 0.20,
  availability numeric not null default 0.15
);
insert into private.match_weights default values;

-- ---------------------------------------------------------------
-- Lock everything down, then open only what clients may read directly
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on all tables in schema private from public, anon, authenticated;

-- Reference data
create policy "relations: read" on public.vibe_category_relations for select to authenticated using (true);
create policy "interests: read" on public.interests for select to authenticated, anon using (true);
grant select on public.vibe_categories, public.vibe_presets, public.interests to anon, authenticated;

-- Your own rows
grant select on public.profiles, public.user_preferences, public.user_interests, public.profile_prompts to authenticated;
create policy "preferences: read own" on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "preferences: update own" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (discoverable, show_online, show_distance, radius_km, notify_vibes, notify_plans, notify_plan_updates,
  notify_sparks, notify_messages, push_enabled, push_previews) on public.user_preferences to authenticated;
create policy "interests: read own" on public.user_interests for select to authenticated using (user_id = (select auth.uid()));
create policy "prompts: read own" on public.profile_prompts for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: read own" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
grant select on public.notifications to authenticated;

-- Conversations: only people currently in them
create function private.in_conversation(p_conversation uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_participants
    where conversation_id = p_conversation and user_id = p_user and left_at is null)
$$;
create function private.blocked_between(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a))
$$;

create policy "conversations: members" on public.conversations for select to authenticated
  using (private.in_conversation(id, (select auth.uid())));
create policy "participants: members" on public.conversation_participants for select to authenticated
  using (private.in_conversation(conversation_id, (select auth.uid())));
create policy "messages: members" on public.messages for select to authenticated
  using (deleted_at is null
    and private.in_conversation(conversation_id, (select auth.uid()))
    and (sender_id is null or not private.blocked_between(sender_id, (select auth.uid()))));
grant select on public.conversations, public.conversation_participants, public.messages to authenticated;

-- Live updates
alter publication supabase_realtime add table public.messages, public.conversation_participants, public.notifications;

-- Typing and presence use private Realtime channels named "conversation:<id>".
create function private.can_use_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic !~ '^conversation:[0-9a-f-]{36}$' then return false; end if;
  return private.in_conversation(substr(p_topic, 14)::uuid, auth.uid());
end $$;
create policy "vibes: listen in own conversations" on realtime.messages for select to authenticated
  using (private.can_use_topic((select realtime.topic())));
create policy "vibes: signal in own conversations" on realtime.messages for insert to authenticated
  with check (private.can_use_topic((select realtime.topic())));

-- Profile photos: tighter limits on the stage 1 bucket
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = '{image/jpeg,image/png,image/webp}' where id = 'avatars';
create policy "avatars: list own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
