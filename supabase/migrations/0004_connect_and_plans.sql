-- Sparks, chat, plans, the local feed, safety, moderation and housekeeping.

-- ---------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------
create function private.system_message(p_conversation uuid, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.messages (conversation_id, body) values (p_conversation, p_body);
  update public.conversations set last_message_at = clock_timestamp() where id = p_conversation;
$$;

create function private.open_direct(p_a uuid, p_b uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; k text := least(p_a, p_b)::text || ':' || greatest(p_a, p_b)::text;
begin
  insert into public.conversations (kind, direct_key) values ('direct', k)
  on conflict (direct_key) do update set closed_at = null returning id into v_id;
  insert into public.conversation_participants (conversation_id, user_id) values (v_id, p_a), (v_id, p_b)
  on conflict (conversation_id, user_id) do update set left_at = null;
  return v_id;
end $$;

create function private.connect(p_a uuid, p_b uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.connections (user_a, user_b) values (least(p_a, p_b), greatest(p_a, p_b)) on conflict do nothing;
  return private.open_direct(p_a, p_b);
end $$;

create function public.send_message(p_conversation uuid, p_body text, p_client_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); c public.conversations; m public.messages; r record; v_name text; v_title text;
begin
  select * into c from public.conversations where id = p_conversation;
  if not found or not private.in_conversation(p_conversation, v_id) then raise exception 'This chat is not available' using errcode = 'P0404'; end if;
  if c.closed_at is not null or (c.kind = 'direct' and exists (select 1 from public.conversation_participants cp
      where cp.conversation_id = c.id and cp.user_id <> v_id and (private.blocked_between(v_id, cp.user_id) or not private.is_active(cp.user_id)))) then
    raise exception 'You can no longer message in this chat';
  end if;
  if private.clean(p_body) is null then raise exception 'Write something first'; end if;
  if char_length(p_body) > 2000 then raise exception 'That message is too long'; end if;
  if p_client_id is not null then
    select * into m from public.messages where sender_id = v_id and client_id = p_client_id;
    if found then return to_jsonb(m) - 'deleted_at'; end if;
  end if;
  perform private.rate_limit(v_id, 'message', 40, interval '1 minute', 'You are sending messages very quickly. Give it a moment.');
  insert into public.messages (conversation_id, sender_id, body, client_id) values (p_conversation, v_id, btrim(p_body), p_client_id) returning * into m;
  update public.conversations set last_message_at = m.created_at where id = p_conversation;
  update public.conversation_participants set last_read_at = m.created_at where conversation_id = p_conversation and user_id = v_id;

  select display_name into v_name from public.profiles where id = v_id;
  if c.kind = 'plan' then select title into v_title from public.vibe_plans where id = c.plan_id; end if;
  for r in select user_id from public.conversation_participants where conversation_id = p_conversation and left_at is null and not muted
    and user_id <> v_id and last_read_at < now() - interval '5 seconds'
  loop
    perform private.notify(r.user_id, 'message', case when v_title is null then v_name else v_name || ' in ' || v_title end,
      left(m.body, 140), jsonb_build_object('conversation_id', p_conversation), v_id, 'chat:' || p_conversation);
  end loop;
  return to_jsonb(m) - 'deleted_at';
end $$;

create function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set deleted_at = now() where id = p_message and sender_id = auth.uid();
end $$;

create function public.mark_conversation_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_participants set last_read_at = clock_timestamp()
  where conversation_id = p_conversation and user_id = auth.uid() and left_at is null;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and dedupe_key = 'chat:' || p_conversation and read_at is null;
end $$;

create function public.mute_conversation(p_conversation uuid, p_muted boolean) returns void
language sql security definer set search_path = '' as $$
  update public.conversation_participants set muted = p_muted where conversation_id = p_conversation and user_id = auth.uid()
$$;

create function public.my_conversations(p_conversation uuid default null) returns jsonb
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
      'unread', (select count(*) from public.messages m where m.conversation_id = c.id and m.deleted_at is null
        and m.created_at > me.last_read_at and m.sender_id is not null and m.sender_id <> me.user_id
        and not private.blocked_between(m.sender_id, me.user_id)),
      'members', case when c.kind = 'plan' then (select jsonb_object_agg(cp.user_id, private.person_card(cp.user_id))
        from public.conversation_participants cp where cp.conversation_id = c.id and not private.blocked_between(cp.user_id, me.user_id)) end) as row
    from public.conversation_participants me
    join public.conversations c on c.id = me.conversation_id
    left join public.conversation_participants o on c.kind = 'direct' and o.conversation_id = c.id and o.user_id <> me.user_id
    where me.user_id = auth.uid() and me.left_at is null and (p_conversation is null or c.id = p_conversation)
      and not (c.kind = 'direct' and private.blocked_between(o.user_id, me.user_id))
    order by c.last_message_at desc limit 100) t
$$;

-- ---------------------------------------------------------------
-- Sparks
-- ---------------------------------------------------------------
create function public.send_spark(p_to uuid, p_message text default null, p_vibe_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); s public.sparks; v_conv uuid; v_name text; v_msg text := private.clean(p_message);
begin
  if p_to = v_id then raise exception 'You cannot spark yourself'; end if;
  if not private.can_view_profile(v_id, p_to) then raise exception 'This person is not available' using errcode = 'P0404'; end if;
  if private.connected(v_id, p_to) then raise exception 'You are already connected'; end if;
  if v_msg ~* '(https?://|www\.)' then raise exception 'Links are not allowed in sparks'; end if;
  if char_length(v_msg) > 200 then raise exception 'Keep it under 200 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(v_id, p_to)::text || greatest(v_id, p_to)::text, 1));

  -- They already sparked me: that makes it mutual.
  select * into s from public.sparks where from_user = p_to and to_user = v_id and status = 'pending';
  if found then
    v_conv := (public.respond_spark(s.id, true)->>'conversation_id')::uuid;
    if v_msg is not null then perform public.send_message(v_conv, v_msg); end if;
    return jsonb_build_object('status', 'connected', 'conversation_id', v_conv);
  end if;
  if exists (select 1 from public.sparks where from_user = v_id and to_user = p_to
      and (status = 'pending' or (status = 'declined' and created_at > now() - interval '30 days'))) then
    raise exception 'You already sent a spark. Give them time to answer.';
  end if;
  perform private.rate_limit(v_id, 'spark', 20, interval '24 hours', 'You have sent 20 sparks today. More tomorrow.');
  insert into public.sparks (from_user, to_user, message, vibe_id)
  values (v_id, p_to, v_msg, (select id from public.vibes where id = p_vibe_id and user_id = p_to)) returning * into s;
  select display_name into v_name from public.profiles where id = v_id;
  perform private.notify(p_to, 'spark_received', v_name || ' sent you a spark', v_msg, jsonb_build_object('spark_id', s.id, 'user_id', v_id), v_id, 'spark:' || s.id);
  return jsonb_build_object('status', 'sent', 'spark_id', s.id);
end $$;

create function public.respond_spark(p_spark uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); s public.sparks; v_conv uuid; v_name text;
begin
  select * into s from public.sparks where id = p_spark and to_user = v_id and status = 'pending' for update;
  if not found or private.blocked_between(v_id, s.from_user) or not private.is_active(s.from_user) then
    raise exception 'This spark is no longer open' using errcode = 'P0404';
  end if;
  update public.sparks set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = s.id;
  update public.notifications set read_at = now() where user_id = v_id and dedupe_key = 'spark:' || s.id and read_at is null;
  if not p_accept then return jsonb_build_object('status', 'declined'); end if;
  v_conv := private.connect(v_id, s.from_user);
  if s.message is not null then
    insert into public.messages (conversation_id, sender_id, body) values (v_conv, s.from_user, s.message);
    update public.conversations set last_message_at = clock_timestamp() where id = v_conv;
  else
    perform private.system_message(v_conv, 'You sparked. Say hi!');
  end if;
  select display_name into v_name from public.profiles where id = v_id;
  perform private.notify(s.from_user, 'spark_accepted', 'You and ' || v_name || ' are connected', 'Your spark was accepted. Say hi!',
    jsonb_build_object('conversation_id', v_conv, 'user_id', v_id), v_id, 'spark_accepted:' || s.id);
  return jsonb_build_object('status', 'connected', 'conversation_id', v_conv);
end $$;

create function public.withdraw_spark(p_spark uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sparks set status = 'withdrawn', responded_at = now() where id = p_spark and from_user = auth.uid() and status = 'pending';
  if found then delete from public.notifications where dedupe_key = 'spark:' || p_spark; end if;
end $$;

-- A declined spark still looks "pending" to its sender, on purpose.
create function public.my_sparks() returns jsonb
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
        where auth.uid() in (user_a, user_b)) t where private.is_active(u)), '[]'))
$$;

create function public.remove_connection(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me();
begin
  delete from public.connections where user_a = least(v_id, p_user) and user_b = greatest(v_id, p_user);
  update public.conversations set closed_at = now() where direct_key = least(v_id, p_user)::text || ':' || greatest(v_id, p_user)::text;
end $$;

-- ---------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------
create function private.plan_when(p public.vibe_plans, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select to_char(p.starts_at at time zone coalesce((select timezone from public.user_preferences where user_id = p_user), 'UTC'), 'Dy FMDD Mon, HH24:MI')
$$;

create function private.can_view_plan(p public.vibe_plans, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.host_id = p_me
    or (not private.blocked_between(p_me, p.host_id) and p.moderation <> 'removed' and (
      exists (select 1 from public.plan_participants x where x.plan_id = p.id and x.user_id = p_me and x.status in ('invited', 'requested', 'approved'))
      or (p.moderation = 'visible' and private.is_active(p.host_id)
        and (p.visibility = 'nearby' or (p.visibility = 'connections' and private.connected(p_me, p.host_id))))))
$$;

create function private.plan_json(p public.vibe_plans, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'title', p.title, 'description', p.description, 'category', p.category,
    'category_name', c.name, 'emoji', c.emoji, 'color1', c.color1, 'color2', c.color2,
    'starts_at', p.starts_at, 'ends_at', p.ends_at, 'area_label', p.area_label, 'max_participants', p.max_participants,
    'approval_required', p.approval_required, 'visibility', p.visibility, 'status', p.status, 'cancel_reason', p.cancel_reason,
    'under_review', p.moderation = 'under_review', 'created_at', p.created_at, 'host', private.person_card(p.host_id),
    'going', (select count(*) from public.plan_participants where plan_id = p.id and status = 'approved'),
    'interested', (select count(*) from public.plan_interest where plan_id = p.id),
    'i_am_interested', exists (select 1 from public.plan_interest where plan_id = p.id and user_id = p_me),
    'my_status', (select status from public.plan_participants where plan_id = p.id and user_id = p_me),
    'is_host', p.host_id = p_me,
    -- Strangers see how many are going, and only the names of people they already know.
    'friends_going', coalesce((select jsonb_agg(private.person_card(x.user_id)) from public.plan_participants x
      where x.plan_id = p.id and x.status = 'approved' and x.role = 'guest' and private.connected(x.user_id, p_me)), '[]'),
    'distance_km', (select private.fuzzy_km(extensions.st_distance(l.geog, p.geog)) from public.user_locations l where l.user_id = p_me),
    'cell', jsonb_build_object('lat', round((extensions.st_y(p.geog::extensions.geometry) / 0.01)::numeric) * 0.01,
      'lng', round((extensions.st_x(p.geog::extensions.geometry) / 0.01)::numeric) * 0.01))
  from public.vibe_categories c where c.slug = p.category
$$;

create function public.create_plan(
  p_title text, p_category text, p_starts_at timestamptz, p_ends_at timestamptz, p_area_label text,
  p_description text default null, p_max int default 6, p_approval boolean default true, p_visibility text default 'nearby',
  p_meeting_point text default null, p_meeting_notes text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans; g extensions.geography; v_conv uuid; r record;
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

  -- Tell people nearby whose vibe or interests fit, and who are not busy then
  if p.visibility = 'nearby' then
    for r in
      select l.user_id from public.user_locations l join public.user_preferences up on up.user_id = l.user_id
      where extensions.st_dwithin(l.geog, p.geog, up.radius_km * 1000) and l.user_id <> v_id
        and up.discoverable and up.notify_plans and l.updated_at > now() - interval '14 days'
        and (exists (select 1 from public.user_interests ui join public.interests i on i.slug = ui.interest where ui.user_id = l.user_id and i.category = p.category)
          or exists (select 1 from public.vibes v where v.user_id = l.user_id and v.status = 'active' and v.ends_at > now()
            and private.vibe_similarity(v.category, v.title, v.preset_id, p.category, p.title, null) >= 0.65))
        and not exists (select 1 from public.vibes b where b.user_id = l.user_id and b.status = 'active' and b.availability = 'busy'
          and b.starts_at < p.ends_at and b.ends_at > p.starts_at)
      order by extensions.st_distance(l.geog, p.geog) limit 200
    loop
      perform private.notify(r.user_id, 'plan_nearby', 'New plan near you: ' || p.title, private.plan_when(p, r.user_id) || ' · ' || p.area_label,
        jsonb_build_object('plan_id', p.id), v_id, 'plan:' || p.id);
    end loop;
  end if;
  return public.get_plan(p.id);
end $$;

create function public.get_plan(p_plan uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans; v_in boolean; v_host boolean;
begin
  select * into p from public.vibe_plans where id = p_plan;
  if not found or not private.can_view_plan(p, v_id) then raise exception 'This plan is not available' using errcode = 'P0404'; end if;
  v_host := p.host_id = v_id;
  v_in := v_host or exists (select 1 from public.plan_participants where plan_id = p.id and user_id = v_id and status = 'approved');
  return private.plan_json(p, v_id) || case when not v_in then '{}'::jsonb else jsonb_build_object(
    'private', (select jsonb_build_object('meeting_point', meeting_point, 'meeting_notes', meeting_notes) from public.plan_private_details where plan_id = p.id),
    'conversation_id', (select id from public.conversations where plan_id = p.id),
    'participants', coalesce((select jsonb_agg(private.person_card(x.user_id) || jsonb_build_object('role', x.role) order by x.role desc, x.created_at)
      from public.plan_participants x where x.plan_id = p.id and x.status = 'approved' and not private.blocked_between(x.user_id, v_id)), '[]')) end
  || case when not v_host then '{}'::jsonb else jsonb_build_object(
    'requests', coalesce((select jsonb_agg(private.person_card(x.user_id) || jsonb_build_object('note', x.note, 'requested_at', x.updated_at) order by x.updated_at)
      from public.plan_participants x where x.plan_id = p.id and x.status = 'requested' and private.is_active(x.user_id)), '[]'),
    'invited', coalesce((select jsonb_agg(private.person_card(x.user_id) order by x.created_at)
      from public.plan_participants x where x.plan_id = p.id and x.status = 'invited'), '[]')) end;
end $$;

create function public.browse_plans(p_radius_km numeric default null, p_category text default null, p_when text default 'any',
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
      select pl from public.vibe_plans pl where pl.status = 'scheduled' and pl.moderation = 'visible' and pl.ends_at > now()
        and extensions.st_dwithin(pl.geog, g, v_radius * 1000) and pl.visibility <> 'invite'
        and pl.starts_at < v_to and pl.ends_at > v_from and (p_category is null or pl.category = p_category)
        and private.can_view_plan(pl, v_id)
      order by pl.starts_at limit least(p_limit, 100)) t), '[]'));
end $$;

create function public.my_plans() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.plan_json(t.pl, auth.uid()) order by (t.pl).starts_at), '[]') from (
    select pl from public.vibe_plans pl join public.plan_participants x on x.plan_id = pl.id and x.user_id = auth.uid()
    where x.status in ('invited', 'requested', 'approved') and pl.moderation <> 'removed' and pl.ends_at > now() - interval '7 days'
      and private.can_view_plan(pl, auth.uid())
    order by pl.starts_at limit 100) t
$$;

create function private.admit(p public.vibe_plans, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_conv uuid;
begin
  if (select count(*) from public.plan_participants where plan_id = p.id and status = 'approved') >= p.max_participants then
    raise exception 'This plan is full';
  end if;
  update public.plan_participants set status = 'approved', updated_at = now() where plan_id = p.id and user_id = p_user;
  delete from public.plan_interest where plan_id = p.id and user_id = p_user;
  select id into v_conv from public.conversations where plan_id = p.id;
  insert into public.conversation_participants (conversation_id, user_id) values (v_conv, p_user)
  on conflict (conversation_id, user_id) do update set left_at = null, joined_at = now(), last_read_at = now();
  perform private.system_message(v_conv, (select display_name from public.profiles where id = p_user) || ' joined the plan');
end $$;

create function public.join_plan(p_plan uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans; x public.plan_participants; v_name text;
begin
  select * into p from public.vibe_plans where id = p_plan for update;
  if not found or not private.can_view_plan(p, v_id) then raise exception 'This plan is not available' using errcode = 'P0404'; end if;
  if p.status <> 'scheduled' or p.ends_at <= now() then raise exception 'This plan is over'; end if;
  select * into x from public.plan_participants where plan_id = p.id and user_id = v_id;
  if x.status = 'approved' or x.status = 'requested' then return public.get_plan(p.id); end if;
  -- "removed" and blocks between guests give the same neutral answer, so nobody learns about a block.
  if x.status = 'removed' or exists (select 1 from public.plan_participants o where o.plan_id = p.id and o.status = 'approved' and private.blocked_between(o.user_id, v_id)) then
    raise exception 'You cannot join this plan';
  end if;
  if x.status = 'declined' then raise exception 'The host has already answered your request'; end if;
  if (select count(*) from public.plan_participants where plan_id = p.id and status = 'approved') >= p.max_participants then raise exception 'This plan is full'; end if;
  perform private.rate_limit(v_id, 'join_plan', 20, interval '24 hours', 'You have joined a lot of plans today. Try again tomorrow.');
  select display_name into v_name from public.profiles where id = v_id;

  insert into public.plan_participants (plan_id, user_id, status, note) values (p.id, v_id, 'requested', private.clean(p_note))
  on conflict (plan_id, user_id) do update set status = 'requested', note = excluded.note, updated_at = now();
  if x.status = 'invited' or not p.approval_required then
    perform private.admit(p, v_id);
    perform private.notify(p.host_id, 'plan_joined', v_name || ' joined your plan', p.title, jsonb_build_object('plan_id', p.id), v_id, 'joined:' || p.id || ':' || v_id);
  else
    perform private.notify(p.host_id, 'plan_request', v_name || ' wants to join your plan', p.title, jsonb_build_object('plan_id', p.id), v_id, 'request:' || p.id || ':' || v_id);
  end if;
  return public.get_plan(p.id);
end $$;

create function public.leave_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); x public.plan_participants; v_conv uuid;
begin
  select * into x from public.plan_participants where plan_id = p_plan and user_id = v_id for update;
  if not found or x.status not in ('invited', 'requested', 'approved') then raise exception 'You are not part of this plan'; end if;
  if x.role = 'host' then raise exception 'You are the host. Cancel the plan instead.'; end if;
  update public.plan_participants set status = 'left', updated_at = now() where plan_id = p_plan and user_id = v_id;
  if x.status = 'approved' then
    select id into v_conv from public.conversations where plan_id = p_plan;
    update public.conversation_participants set left_at = now() where conversation_id = v_conv and user_id = v_id;
    perform private.system_message(v_conv, (select display_name from public.profiles where id = v_id) || ' left the plan');
  end if;
end $$;

create function private.hosted_plan(p_plan uuid, p_me uuid) returns public.vibe_plans
language plpgsql security definer set search_path = '' as $$
declare p public.vibe_plans;
begin
  select * into p from public.vibe_plans where id = p_plan and host_id = p_me for update;
  if not found then raise exception 'Only the host can do that' using errcode = '42501'; end if;
  if p.status <> 'scheduled' then raise exception 'This plan is over'; end if;
  return p;
end $$;

create function public.respond_to_request(p_plan uuid, p_user uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans := private.hosted_plan(p_plan, v_id);
begin
  if not exists (select 1 from public.plan_participants where plan_id = p.id and user_id = p_user and status = 'requested') then
    raise exception 'That request is no longer open';
  end if;
  if p_approve then
    perform private.admit(p, p_user);
    perform private.notify(p_user, 'plan_approved', 'You are in: ' || p.title, 'The meeting point and group chat are open for you now.',
      jsonb_build_object('plan_id', p.id), v_id, 'approved:' || p.id);
  else
    update public.plan_participants set status = 'declined', updated_at = now() where plan_id = p.id and user_id = p_user;
    perform private.notify(p_user, 'plan_declined', 'Not this time', '“' || p.title || '” could not fit you in. There are more plans near you.',
      jsonb_build_object('category', p.category), v_id, 'declined:' || p.id);
  end if;
  return public.get_plan(p.id);
end $$;

create function private.drop_guest(p_plan uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.plan_participants set status = 'removed', updated_at = now()
  where plan_id = p_plan and user_id = p_user and role = 'guest' and status in ('invited', 'requested', 'approved');
  update public.conversation_participants set left_at = now()
  where user_id = p_user and left_at is null and conversation_id = (select id from public.conversations where plan_id = p_plan);
end $$;

create function public.remove_from_plan(p_plan uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans := private.hosted_plan(p_plan, v_id);
begin
  perform private.drop_guest(p.id, p_user);
  return public.get_plan(p.id);
end $$;

create function public.update_plan(p_plan uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); o public.vibe_plans := private.hosted_plan(p_plan, v_id); n public.vibe_plans; d public.plan_private_details; r record; v_moved boolean;
begin
  if (p->>'max_participants')::int < (select count(*) from public.plan_participants where plan_id = o.id and status = 'approved') then
    raise exception 'More people than that are already going';
  end if;
  if (p->>'starts_at')::timestamptz < now() and (p->>'starts_at')::timestamptz <> o.starts_at then raise exception 'Pick a time in the future'; end if;
  select * into d from public.plan_private_details where plan_id = o.id;
  update public.vibe_plans set
    title = coalesce(private.clean(p->>'title'), title),
    description = case when p ? 'description' then private.clean(p->>'description') else description end,
    starts_at = coalesce((p->>'starts_at')::timestamptz, starts_at), ends_at = coalesce((p->>'ends_at')::timestamptz, ends_at),
    area_label = coalesce(private.clean(p->>'area_label'), area_label),
    max_participants = coalesce((p->>'max_participants')::int, max_participants),
    approval_required = coalesce((p->>'approval_required')::boolean, approval_required), updated_at = now()
  where id = o.id returning * into n;
  update public.plan_private_details set
    meeting_point = case when p ? 'meeting_point' then private.clean(p->>'meeting_point') else meeting_point end,
    meeting_notes = case when p ? 'meeting_notes' then private.clean(p->>'meeting_notes') else meeting_notes end
  where plan_id = o.id;
  v_moved := n.starts_at <> o.starts_at or n.area_label <> o.area_label
    or (select meeting_point from public.plan_private_details where plan_id = o.id) is distinct from d.meeting_point;
  if v_moved then
    for r in select user_id from public.plan_participants where plan_id = o.id and status = 'approved' and user_id <> v_id loop
      perform private.notify(r.user_id, 'plan_updated', n.title || ' has changed', private.plan_when(n, r.user_id) || ' · ' || n.area_label,
        jsonb_build_object('plan_id', n.id), v_id, 'updated:' || n.id || ':' || extract(epoch from clock_timestamp()));
    end loop;
  end if;
  return public.get_plan(o.id);
end $$;

create function private.cancel_plan(p public.vibe_plans, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.vibe_plans set status = 'cancelled', cancel_reason = private.clean(p_reason), updated_at = now() where id = p.id;
  for r in select user_id from public.plan_participants where plan_id = p.id and status in ('approved', 'requested', 'invited') and user_id <> p.host_id loop
    perform private.notify(r.user_id, 'plan_cancelled', p.title || ' was cancelled', private.clean(p_reason), jsonb_build_object('plan_id', p.id), null, 'cancelled:' || p.id);
  end loop;
  perform private.system_message((select id from public.conversations where plan_id = p.id), 'This plan was cancelled');
end $$;

create function public.cancel_plan(p_plan uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.cancel_plan(private.hosted_plan(p_plan, private.me()), p_reason); end $$;

create function public.toggle_plan_interest(p_plan uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans; n int;
begin
  select * into p from public.vibe_plans where id = p_plan;
  if not found or not private.can_view_plan(p, v_id) then raise exception 'This plan is not available' using errcode = 'P0404'; end if;
  delete from public.plan_interest where plan_id = p_plan and user_id = v_id;
  if found then return false; end if;
  insert into public.plan_interest (plan_id, user_id) values (p_plan, v_id);
  select count(*) into n from public.plan_interest where plan_id = p_plan;
  if n in (1, 3, 5, 10, 25) then
    perform private.notify(p.host_id, 'plan_interest', case when n = 1 then 'Someone is interested in your plan' else n || ' people are interested in your plan' end,
      p.title, jsonb_build_object('plan_id', p.id), v_id, 'interested:' || p.id || ':' || n);
  end if;
  return true;
end $$;

-- Connections first, then nearby people whose vibe or interests fit the plan.
create function public.invite_suggestions(p_plan uuid) returns jsonb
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
        union select ul.user_id from public.user_locations ul join public.user_preferences up on up.user_id = ul.user_id and up.discoverable
          where extensions.st_dwithin(ul.geog, p.geog, 10000))
      and l.id <> v_id and private.can_view_profile(v_id, l.id)
      and not exists (select 1 from public.plan_participants x where x.plan_id = p.id and x.user_id = l.id)
    limit 200) t where con or fits), '[]');
end $$;

create function public.invite_to_plan(p_plan uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); p public.vibe_plans := private.hosted_plan(p_plan, v_id); v_status text;
begin
  if not private.can_view_profile(v_id, p_user) or p_user = v_id then raise exception 'This person is not available' using errcode = 'P0404'; end if;
  select status into v_status from public.plan_participants where plan_id = p.id and user_id = p_user;
  if v_status = 'requested' then return public.respond_to_request(p.id, p_user, true); end if;
  if v_status is not null then raise exception 'They already have an answer to this plan'; end if;
  perform private.rate_limit(v_id, 'invite', 30, interval '24 hours', 'You have invited 30 people today. More tomorrow.');
  insert into public.plan_participants (plan_id, user_id, status, invited_by) values (p.id, p_user, 'invited', v_id);
  perform private.notify(p_user, 'plan_invite', (select display_name from public.profiles where id = v_id) || ' invited you to a plan',
    p.title || ' · ' || private.plan_when(p, p_user), jsonb_build_object('plan_id', p.id), v_id, 'invite:' || p.id);
  return public.get_plan(p.id);
end $$;

-- ---------------------------------------------------------------
-- Around you: a short, finite list of ways to meet, not an endless feed
-- ---------------------------------------------------------------
create function public.local_feed() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me(); g extensions.geography; v_radius numeric;
begin
  select l.geog, greatest(up.radius_km, 5) into g, v_radius from public.user_locations l join public.user_preferences up using (user_id) where l.user_id = v_id;
  if g is null then return '[]'; end if;
  return coalesce((select jsonb_agg(item order by at desc) from (
    (select pl.created_at as at, jsonb_build_object('kind', 'plan', 'at', pl.created_at, 'plan', private.plan_json(pl, v_id)) as item
      from public.vibe_plans pl where pl.status = 'scheduled' and pl.moderation = 'visible' and pl.starts_at > now() and pl.visibility <> 'invite'
        and pl.host_id <> v_id and extensions.st_dwithin(pl.geog, g, v_radius * 1000) and private.can_view_plan(pl, v_id)
        -- A plan people joined today is listed once, below
        and not (pl.visibility = 'nearby' and exists (select 1 from public.plan_participants x where x.plan_id = pl.id
          and x.role = 'guest' and x.status = 'approved' and x.updated_at > now() - interval '24 hours'))
      order by pl.created_at desc limit 8)
    union all
    (select x.at, jsonb_build_object('kind', 'joined', 'at', x.at, 'count', x.n, 'plan', private.plan_json(pl, v_id))
      from (select plan_id, max(updated_at) as at, count(*) as n from public.plan_participants
        where role = 'guest' and status = 'approved' and updated_at > now() - interval '24 hours' group by plan_id) x
      join public.vibe_plans pl on pl.id = x.plan_id
      where pl.status = 'scheduled' and pl.moderation = 'visible' and pl.starts_at > now() and pl.visibility = 'nearby' and pl.host_id <> v_id
        and extensions.st_dwithin(pl.geog, g, v_radius * 1000) and private.can_view_plan(pl, v_id)
      order by x.at desc limit 4)
    union all
    (select v.created_at, jsonb_build_object('kind', 'vibe', 'at', v.created_at, 'vibe', private.vibe_json(v), 'person', private.person_card(v.user_id),
        'distance_km', case when up.show_distance then private.fuzzy_km(extensions.st_distance(l.geog, g)) end, 'relationship', private.relationship(v_id, v.user_id))
      from public.vibes v join public.user_locations l on l.user_id = v.user_id join public.user_preferences up on up.user_id = v.user_id and up.discoverable
      where v.status = 'active' and v.moderation = 'visible' and v.visibility = 'nearby' and v.ends_at > now() and v.user_id <> v_id
        and extensions.st_dwithin(l.geog, g, v_radius * 1000) and private.is_active(v.user_id) and not private.blocked_between(v_id, v.user_id)
      order by v.created_at desc limit 10)) t), '[]');
end $$;

-- ---------------------------------------------------------------
-- Blocking and reporting
-- ---------------------------------------------------------------
create function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); r record;
begin
  if p_user = v_id then raise exception 'You cannot block yourself'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) select v_id, id from public.profiles where id = p_user on conflict do nothing;
  delete from public.connections where user_a = least(v_id, p_user) and user_b = greatest(v_id, p_user);
  update public.sparks set status = 'withdrawn', responded_at = now() where status = 'pending'
    and ((from_user = v_id and to_user = p_user) or (from_user = p_user and to_user = v_id));
  update public.conversations set closed_at = now() where direct_key = least(v_id, p_user)::text || ':' || greatest(v_id, p_user)::text;
  delete from public.notifications where (user_id = v_id and actor_id = p_user) or (user_id = p_user and actor_id = v_id);
  delete from public.vibe_matches m using public.vibes a, public.vibes b where a.id = m.vibe_id and b.id = m.matched_vibe_id
    and ((a.user_id = v_id and b.user_id = p_user) or (a.user_id = p_user and b.user_id = v_id));
  -- Neither stays a guest at the other's upcoming plan
  for r in select p.id, x.user_id from public.vibe_plans p join public.plan_participants x on x.plan_id = p.id and x.role = 'guest'
    where p.status = 'scheduled' and ((p.host_id = v_id and x.user_id = p_user) or (p.host_id = p_user and x.user_id = v_id)) loop
    perform private.drop_guest(r.id, r.user_id);
  end loop;
end $$;

create function public.unblock_user(p_user uuid) returns void
language sql security definer set search_path = '' as $$ delete from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user $$;

create function public.my_blocks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'blocked_at', b.created_at) order by b.created_at desc), '[]')
  from public.user_blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid()
$$;

create function public.report_content(p_type text, p_target uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.me(); v_owner uuid; v_snap jsonb; n int;
begin
  if p_type = 'user' then
    select id, jsonb_build_object('name', display_name, 'bio', bio, 'photo_path', photo_path) into v_owner, v_snap from public.profiles where id = p_target;
  elsif p_type = 'vibe' then
    select user_id, jsonb_build_object('title', title, 'description', description) into v_owner, v_snap from public.vibes where id = p_target;
  elsif p_type = 'plan' then
    select host_id, jsonb_build_object('title', title, 'description', description, 'area', area_label) into v_owner, v_snap from public.vibe_plans where id = p_target;
  elsif p_type = 'message' then
    -- Only someone in the chat can report a message; moderators then see that message, not the chat.
    select sender_id, jsonb_build_object('body', body, 'sent_at', created_at) into v_owner, v_snap from public.messages
    where id = p_target and private.in_conversation(conversation_id, v_id);
  end if;
  if v_owner is null then raise exception 'We could not find that to report' using errcode = 'P0404'; end if;
  if v_owner = v_id then raise exception 'That is yours'; end if;
  perform private.rate_limit(v_id, 'report', 20, interval '24 hours', 'You have sent many reports today. If you are in danger, contact the emergency services.');
  insert into public.user_reports (reporter_id, target_type, target_id, reported_user_id, reason, details, snapshot)
  values (v_id, p_type, p_target, v_owner, p_reason, private.clean(p_details), v_snap)
  on conflict (reporter_id, target_type, target_id) do nothing;
  -- Three different people reporting hides a vibe or plan until a moderator looks.
  select count(distinct reporter_id) into n from public.user_reports where target_type = p_type and target_id = p_target and status = 'open';
  if n >= 3 then
    if p_type = 'vibe' then update public.vibes set moderation = 'under_review' where id = p_target and moderation = 'visible';
    elsif p_type = 'plan' then update public.vibe_plans set moderation = 'under_review' where id = p_target and moderation = 'visible'; end if;
  end if;
end $$;

-- ---------------------------------------------------------------
-- Moderation
-- ---------------------------------------------------------------
create function private.moderator() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := private.me();
begin
  if not exists (select 1 from public.profiles where id = v_id and role in ('moderator', 'admin')) then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
  return v_id;
end $$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return jsonb_build_object(
    'people', (select count(*) from public.profiles where not is_demo), 'demo_people', (select count(*) from public.profiles where is_demo),
    'live_vibes', (select count(*) from public.vibes where status = 'active' and starts_at <= now() and ends_at > now()),
    'upcoming_plans', (select count(*) from public.vibe_plans where status = 'scheduled' and starts_at > now()),
    'open_reports', (select count(*) from public.user_reports where status = 'open'),
    'sparks_7d', (select count(*) from public.sparks where created_at > now() - interval '7 days'),
    'connections_7d', (select count(*) from public.connections where created_at > now() - interval '7 days'));
end $$;

create function public.admin_reports(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason,
      'details', r.details, 'snapshot', r.snapshot, 'status', r.status, 'created_at', r.created_at,
      'reporter', (select display_name from public.profiles where id = r.reporter_id),
      'reported', (select jsonb_build_object('id', p.id, 'name', p.display_name, 'status', p.status, 'suspended_until', p.suspended_until, 'verification', p.verification)
        from public.profiles p where p.id = r.reported_user_id),
      'content_state', case r.target_type when 'vibe' then (select moderation from public.vibes where id = r.target_id)
        when 'plan' then (select moderation from public.vibe_plans where id = r.target_id)
        when 'message' then (select case when deleted_at is null then 'visible' else 'removed' end from public.messages where id = r.target_id) end,
      'reports_against', (select count(*) from public.user_reports x where x.reported_user_id = r.reported_user_id),
      'history', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'note', a.note, 'created_at', a.created_at) order by a.created_at desc)
        from public.moderation_actions a where a.target_user_id = r.reported_user_id), '[]')) order by r.created_at)
    from (select * from public.user_reports where status = p_status order by created_at limit 100) r), '[]');
end $$;

create function private.moderate(p_mod uuid, p_user uuid, p_action text, p_note text, p_days int, p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; pl public.vibe_plans;
begin
  select * into t from public.profiles where id = p_user;
  if not found then raise exception 'That person no longer has an account'; end if;
  if p_user = p_mod then raise exception 'You cannot moderate yourself'; end if;
  if t.role <> 'member' and not exists (select 1 from public.profiles where id = p_mod and role = 'admin') then
    raise exception 'Only an admin can act on the team' using errcode = '42501';
  end if;
  if p_action = 'warn' then
    perform private.notify(p_user, 'safety', 'A note from the Vibes team', coalesce(private.clean(p_note), 'Something you shared broke our community rules. Please keep it kind.'),
      '{}', null, 'warn:' || gen_random_uuid());
  elsif p_action = 'suspend' then
    update public.profiles set status = 'suspended', suspended_until = now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 365))) where id = p_user;
  elsif p_action = 'ban' then
    update public.profiles set status = 'banned', suspended_until = null where id = p_user;
    update auth.users set banned_until = now() + interval '100 years' where id = p_user;
    delete from public.device_tokens where user_id = p_user;
  elsif p_action = 'reinstate' then
    update public.profiles set status = 'active', suspended_until = null where id = p_user;
    update auth.users set banned_until = null where id = p_user;
  elsif p_action in ('verify', 'unverify') then
    update public.profiles set verification = case p_action when 'verify' then 'verified' else 'none' end where id = p_user;
  end if;
  if p_action in ('suspend', 'ban') then
    update public.vibes set status = 'cancelled' where user_id = p_user and status = 'active';
    for pl in select * from public.vibe_plans where host_id = p_user and status = 'scheduled' and starts_at > now() loop
      perform private.cancel_plan(pl, null);
    end loop;
  end if;
  insert into public.moderation_actions (report_id, moderator_id, target_user_id, action, note) values (p_report, p_mod, p_user, p_action, private.clean(p_note));
end $$;

create function public.admin_resolve_report(p_report uuid, p_action text, p_note text default null, p_days int default 7) returns void
language plpgsql security definer set search_path = '' as $$
declare v_mod uuid := private.moderator(); r public.user_reports; pl public.vibe_plans; v_state text;
begin
  select * into r from public.user_reports where id = p_report for update;
  if not found then raise exception 'Report not found'; end if;
  if p_action in ('dismiss', 'restore_content', 'remove_content') then
    v_state := case p_action when 'remove_content' then 'removed' else 'visible' end;
    if r.target_type = 'vibe' then update public.vibes set moderation = v_state where id = r.target_id;
    elsif r.target_type = 'plan' then
      select * into pl from public.vibe_plans where id = r.target_id;
      if p_action = 'remove_content' and pl.status = 'scheduled' then perform private.cancel_plan(pl, 'Removed by the Vibes team'); end if;
      update public.vibe_plans set moderation = v_state where id = r.target_id;
    elsif r.target_type = 'message' then
      if p_action <> 'dismiss' then update public.messages set deleted_at = case p_action when 'remove_content' then now() end where id = r.target_id; end if;
    elsif p_action = 'remove_content' then
      update public.profiles set bio = null, photo_path = null where id = r.target_id;
      delete from public.profile_prompts where user_id = r.target_id;
    end if;
    insert into public.moderation_actions (report_id, moderator_id, target_user_id, action, note) values (r.id, v_mod, r.reported_user_id, p_action, private.clean(p_note));
  elsif p_action in ('warn', 'suspend', 'ban') then
    perform private.moderate(v_mod, r.reported_user_id, p_action, p_note, p_days, r.id);
  else raise exception 'Unknown action'; end if;
  update public.user_reports set status = case p_action when 'dismiss' then 'dismissed' else 'resolved' end, resolved_at = now()
  where status = 'open' and target_type = r.target_type and target_id = r.target_id;
end $$;

create function public.admin_moderate_user(p_user uuid, p_action text, p_note text default null, p_days int default 7) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_action not in ('warn', 'suspend', 'ban', 'reinstate', 'verify', 'unverify') then raise exception 'Unknown action'; end if;
  perform private.moderate(private.moderator(), p_user, p_action, p_note, p_days, null);
end $$;

create function public.admin_find_people(p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'city', p.city, 'status', p.status, 'role', p.role,
      'suspended_until', p.suspended_until, 'verification', p.verification, 'is_demo', p.is_demo, 'created_at', p.created_at,
      'reports_against', (select count(*) from public.user_reports x where x.reported_user_id = p.id)))
    from (select * from public.profiles where display_name ilike '%' || replace(replace(p_query, '\', '\\'), '%', '\%') || '%' or id::text = p_query order by created_at desc limit 25) p), '[]');
end $$;

-- ---------------------------------------------------------------
-- Your data: export and erase (UK GDPR access, portability and erasure)
-- ---------------------------------------------------------------
create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := auth.uid();
begin
  if v_id is null then raise exception 'Please sign in first' using errcode = '28000'; end if;
  return jsonb_build_object('exported_at', now(), 'profile', public.my_profile(),
    'email', (select email from auth.users where id = v_id),
    'preferences', (select to_jsonb(x) from public.user_preferences x where user_id = v_id),
    'vibes', (select coalesce(jsonb_agg(to_jsonb(x) order by created_at), '[]') from public.vibes x where user_id = v_id),
    'plans_hosted', (select coalesce(jsonb_agg(to_jsonb(x) - 'geog' order by created_at), '[]') from public.vibe_plans x where host_id = v_id),
    'plans_joined', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.title, 'starts_at', p.starts_at, 'status', x.status)), '[]')
      from public.plan_participants x join public.vibe_plans p on p.id = x.plan_id where x.user_id = v_id and x.role = 'guest'),
    'sparks_sent', (select coalesce(jsonb_agg(jsonb_build_object('message', message, 'created_at', created_at)), '[]') from public.sparks where from_user = v_id),
    'connections', (select count(*) from public.connections where v_id in (user_a, user_b)),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'created_at', created_at) order by created_at), '[]') from public.messages where sender_id = v_id),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'created_at', created_at)), '[]') from public.notifications where user_id = v_id),
    'blocks', (select count(*) from public.user_blocks where blocker_id = v_id),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('type', target_type, 'reason', reason, 'details', details, 'created_at', created_at)), '[]') from public.user_reports where reporter_id = v_id));
end $$;

-- Erases the account and, through the foreign keys, everything attached to it.
-- Reports about the person stay without their id, so safety history is not lost.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid(); pl public.vibe_plans;
begin
  if v_id is null then raise exception 'Please sign in first' using errcode = '28000'; end if;
  for pl in select * from public.vibe_plans where host_id = v_id and status = 'scheduled' and starts_at > now() loop
    perform private.cancel_plan(pl, 'The host left Vibes');
  end loop;
  update public.user_reports set snapshot = '{}' where reported_user_id = v_id and status <> 'open';
  delete from private.rate_events where user_id = v_id;
  delete from auth.users where id = v_id;
end $$;

-- ---------------------------------------------------------------
-- Housekeeping, every minute
-- ---------------------------------------------------------------
create function private.maintenance() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.vibes set status = 'expired', updated_at = now() where status = 'active' and ends_at <= now();
  update public.vibe_plans set status = 'completed', updated_at = now() where status = 'scheduled' and ends_at <= now();
  update public.profiles set status = 'active', suspended_until = null where status = 'suspended' and suspended_until <= now();
  -- Reminders: the day before, and two hours before
  for r in select p, x.user_id, case when p.starts_at <= now() + interval '2 hours' then 'soon' else 'day' end as kind
    from public.vibe_plans p join public.plan_participants x on x.plan_id = p.id and x.status = 'approved'
    where p.status = 'scheduled' and p.moderation = 'visible' and p.starts_at > now()
      and (p.starts_at <= now() + interval '2 hours'
        or (p.starts_at between now() + interval '23 hours' and now() + interval '24 hours' and p.created_at < now() - interval '1 hour'))
  loop
    perform private.notify(r.user_id, 'plan_reminder', case r.kind when 'soon' then 'Starting soon: ' else 'Tomorrow: ' end || (r.p).title,
      private.plan_when(r.p, r.user_id) || ' · ' || (r.p).area_label, jsonb_build_object('plan_id', (r.p).id), null, 'reminder:' || r.kind || ':' || (r.p).id);
  end loop;
  -- Keep only what is needed
  delete from private.rate_events where created_at < now() - interval '2 days';
  delete from public.discovery_passes where until <= now();
  delete from public.user_locations where updated_at < now() - interval '30 days';
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from public.vibes where status <> 'active' and ends_at < now() - interval '90 days';
end $$;

-- Calls the push-dispatch edge function when there is something to send.
-- Set two Vault secrets to switch it on: vibes_push_url and vibes_push_secret (see docs/SETUP.md).
create function private.dispatch_push() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from public.notifications where pushed_at is null and read_at is null and created_at > now() - interval '1 hour') then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'vibes_push_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'vibes_push_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), body := '{}'::jsonb);
end $$;

create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('vibes-maintenance', '* * * * *', 'select private.maintenance()');
select cron.schedule('vibes-push', '10 seconds', 'select private.dispatch_push()');

-- ---------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_conversation(uuid, uuid), private.blocked_between(uuid, uuid), private.can_use_topic(text) to authenticated;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('claim_push_batch', 'drop_device_tokens') then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname <> 'enforce_adult' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
