-- Run after supabase_stubs.sql and the migration. Fails loudly on any wrong result.
\set ON_ERROR_STOP on
grant select, insert, update, delete on all tables in schema public to authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-00000000000d');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000a','Ana','1997-03-01');
-- cannot create someone else's profile
do $$ begin
  insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000b','Fake','1990-01-01');
  raise exception 'FAIL: inserted another person''s profile';
exception when insufficient_privilege then raise notice 'ok: RLS blocked foreign profile'; end $$;
select set_my_vibe((select id from vibes where name='Wine & deep talk'),'Candles and jazz',30,'Date',4,51.50741,-0.12775);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
-- under 18 refused
do $$ begin
  insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000b','Kid', current_date - interval '16 years');
  raise exception 'FAIL: minor accepted';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: under-18 refused'; end $$;
insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000b','Leo','1993-05-02');
select set_my_vibe((select id from vibes where name='Wine & deep talk'),'Natural wine',40,'Date',4,51.515,-0.13);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000c','Zara','1995-01-01');
-- custom vibe in the romance family; second call with different case returns same id
select create_vibe('Poetry at midnight','romance','#ff3d6e','#7a1035') is not distinct from create_vibe('poetry AT midnight','romance','#ff3d6e','#7a1035') as same_id \gset
\if :same_id \echo ok: custom vibe deduplicated \else \echo FAIL dedupe \q \endif
select set_my_vibe((select id from vibes where name='Poetry at midnight'),null,60,'Anything',2,51.52,-0.12);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
insert into profiles (id, display_name, birthdate) values ('00000000-0000-0000-0000-00000000000d','Far','1990-01-01');
select set_my_vibe((select id from vibes where name='Wine & deep talk'),null,50,'Date',4,52.48,-1.89); -- Birmingham

-- As Ana: Leo (same vibe) first, Zara (same family) second, Far not at all
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select string_agg(display_name || ':' || same_vibe || ':' || km, ', ' order by same_vibe desc, km) as near from people_near_me(5) \gset
\echo near = :near
select :'near' = 'Leo:true:0.9, Zara:false:1.5' as ok_near \gset
\if :ok_near \echo ok: nearby matching \else \echo FAIL nearby \q \endif
-- coordinates stored rounded
select count(*) = 0 as hidden from current_vibes where user_id <> auth.uid() \gset
\if :hidden \echo ok: other people rows hidden \else \echo FAIL rows visible \q \endif
select (select lat from current_vibes) = 51.507 as rounded \gset
\if :rounded \echo ok: location rounded \else \echo FAIL rounding \q \endif
select count(*) = 1 as one from profiles \gset
\if :one \echo ok: birthdates of others hidden \else \echo FAIL profiles visible \q \endif
select age > 18 as aged from public_profiles where display_name='Leo' \gset
\if :aged \echo ok: public profile shows age \else \echo FAIL public profile \q \endif
\echo ALL TESTS PASSED
