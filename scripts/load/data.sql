-- Fills a LOCAL database with made-up people for load testing. Never run this on a live project.
-- psql -v people=1000000 -f data.sql   (scripts/load/run.mjs does this for you)
\set ON_ERROR_STOP on
set session_replication_role = replica; -- skip triggers and foreign keys while loading
set synchronous_commit = off;
set maintenance_work_mem = '512MB';

create or replace function pg_temp.uid(i bigint) returns uuid language sql immutable as $$ select md5('load-' || i)::uuid $$;
-- 40% live in one very large city, the rest in 40 smaller ones.
create temp table place as
  select n, case when n = 0 then 51.5245 else 50.5 + (n * 37 % 60) / 10.0 end as lat,
         case when n = 0 then -0.0785 else -4.5 + (n * 53 % 50) / 10.0 end as lng, case when n = 0 then 6.0 else 3.0 end as km
  from generate_series(0, 40) n;
create temp table who as
  select i, pg_temp.uid(i) as id, case when random() < 0.4 then 0 else 1 + floor(random() * 40)::int end as n,
    sqrt(-2 * ln(1 - random())) as r, 2 * pi() * random() as a
  from generate_series(1, :people) i;

insert into auth.users (id, instance_id, aud, role, email, created_at)
  select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'load-' || i || '@load.test', now() - random() * interval '1 year' from who;
insert into public.profiles (id, display_name, birthdate, bio, city, is_demo, created_at)
  select id, 'Load ' || i, date '1980-01-01' + (random() * 8000)::int, 'Made up for a load test', 'Loadtown', true, now() - random() * interval '1 year' from who;
insert into public.user_preferences (user_id) select id from who;
insert into public.user_locations (user_id, geog, area_label, updated_at)
  select id, private.approximate(p.lat + r * p.km * sin(a) / 111.2, p.lng + r * p.km * cos(a) / 69), 'Loadtown', now() - random() * interval '20 days' from who join place p using (n);
insert into public.user_interests (user_id, interest)
  select id, t.slug from who cross join lateral (select slug from (select slug, row_number() over (order by slug) - 1 as k, count(*) over () as c from public.interests) s
    where (s.k + who.i) % (s.c / 5) = 0) t on conflict do nothing;

-- A third of people have a vibe on now or coming up. Everyone has two old ones.
create temp table preset as select row_number() over (order by name) - 1 as k, count(*) over () as c, * from public.vibe_presets where is_active;
insert into public.vibes (user_id, preset_id, category, title, emoji, slot, starts_at, ends_at)
  select w.id, p.id, p.category, p.name, p.emoji, 'tonight', now() - interval '10 minutes' + (w.i % 4) * interval '3 hours', now() + interval '20 hours'
  from who w join preset p on p.k = w.i * 7 % p.c where w.i % 3 = 0;
insert into public.vibes (user_id, preset_id, category, title, emoji, slot, starts_at, ends_at, status, created_at)
  select w.id, p.id, p.category, p.name, p.emoji, 'tonight', now() - d * interval '9 days', now() - d * interval '9 days' + interval '5 hours', 'expired', now() - d * interval '9 days'
  from who w cross join generate_series(1, 2) d join preset p on p.k = w.i * d % p.c;

-- Two connections each, with a chat of ten messages for half of them
create temp table pair as select a.id as x, b.id as y, a.i, d, gen_random_uuid() as conv from who a cross join generate_series(1, 2) d join who b on b.i = a.i + d * 11;
insert into public.connections (user_a, user_b) select least(x, y), greatest(x, y) from pair on conflict do nothing;
insert into public.conversations (id, kind, direct_key, last_message_at) select conv, 'direct', least(x, y) || ':' || greatest(x, y), now() - random() * interval '30 days' from pair where i % 2 = 0;
insert into public.conversation_participants (conversation_id, user_id, last_read_at)
  select conv, u, now() - random() * interval '5 days' from pair cross join lateral (values (x), (y)) v (u) where i % 2 = 0;
insert into public.messages (conversation_id, sender_id, body, created_at)
  select conv, case when m % 2 = 0 then x else y end, 'Load test message ' || m, now() - m * interval '7 hours' from pair cross join generate_series(1, 10) m where i % 2 = 0;
insert into public.notifications (user_id, type, title, body, dedupe_key, read_at, pushed_at, created_at)
  select id, 'vibe_match', 'Someone near you is feeling the same vibe', 'Load test', 'load:' || k, case when k > 1 then now() end, now(), now() - k * interval '6 days'
  from who cross join generate_series(1, 5) k;
insert into public.vibe_plans (id, host_id, title, category, starts_at, ends_at, area_label, geog)
  select md5('plan-' || w.i)::uuid, w.id, 'Load plan ' || w.i, p.category, now() + (w.i % 200) * interval '1 hour', now() + (w.i % 200) * interval '1 hour' + interval '3 hours', 'Loadtown', l.geog
  from who w join public.user_locations l on l.user_id = w.id join preset p on p.k = w.i % p.c where w.i % 25 = 0;
insert into public.plan_participants (plan_id, user_id, role, status, updated_at)
  select md5('plan-' || w.i)::uuid, case when g = 0 then w.id else pg_temp.uid(1 + (w.i + g * 101) % :people) end, case when g = 0 then 'host' else 'guest' end, 'approved', now() - random() * interval '3 days'
  from who w cross join generate_series(0, 3) g where w.i % 25 = 0 on conflict do nothing;
analyze;
