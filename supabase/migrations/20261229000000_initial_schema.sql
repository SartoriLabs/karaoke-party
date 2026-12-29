-- Karaoke Party: initial schema.
--
-- Conventions:
-- * RLS is enabled on every table.
-- * Auto-grant on new tables is OFF in this project, so every grant is explicit.
-- * Clients only read tables directly. Every write goes through a SECURITY DEFINER
--   function that validates the request and raises a Portuguese error message.
-- * Admins are Supabase Auth users listed in public.admins. Guests are Supabase
--   anonymous users with one participant row per room.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  -- Internal, non-guessable login email. The UI logs in by username; the server
  -- maps it to this email so the lockout in admin_login_attempts can't be bypassed.
  email text not null unique,
  created_at timestamptz not null default now(),
  constraint admins_username_format check (username ~ '^[a-z0-9_.-]{3,32}$')
);
create unique index admins_username_key on public.admins (lower(username));

create table public.admin_login_attempts (
  username text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  last_failed_at timestamptz
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  admin_id uuid not null references public.admins (user_id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  current_item_id uuid,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint rooms_title_length check (char_length(title) between 1 and 60)
);
create index rooms_admin_idx on public.rooms (admin_id, created_at desc);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (room_id, user_id),
  constraint participants_name_length check (char_length(name) between 1 and 15)
);
create unique index participants_room_name_key on public.participants (room_id, lower(name));
create index participants_user_idx on public.participants (user_id);

-- One library shared by every admin and room.
create table public.songs (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null,
  thumbnail_url text,
  channel_title text,
  embeddable boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index songs_title_idx on public.songs (lower(title));

create table public.queue_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  video_id text not null references public.songs (video_id),
  requested_by uuid not null references public.participants (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'playing', 'done', 'skipped', 'failed', 'removed')),
  position bigint generated always as identity,
  vote_sum integer not null default 0,
  vote_count integer not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index queue_items_room_status_idx on public.queue_items (room_id, status, position);
create unique index queue_items_pending_video_key on public.queue_items (room_id, video_id)
  where status = 'pending';

alter table public.rooms
  add constraint rooms_current_item_fk foreign key (current_item_id)
  references public.queue_items (id) on delete set null;

-- Everyone singing a queue item: the requester plus up to 3 invited co-singers.
create table public.queue_singers (
  queue_item_id uuid not null references public.queue_items (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  is_requester boolean not null default false,
  primary key (queue_item_id, participant_id)
);
create index queue_singers_participant_idx on public.queue_singers (participant_id);
create index queue_singers_room_idx on public.queue_singers (room_id);

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  queue_item_id uuid not null references public.queue_items (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now()
);
create index reactions_item_participant_idx on public.reactions (queue_item_id, participant_id);
create index reactions_room_idx on public.reactions (room_id, created_at desc);

-- Votes are secret: a guest can only read their own vote.
create table public.votes (
  queue_item_id uuid not null references public.queue_items (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (queue_item_id, participant_id)
);
create index votes_room_idx on public.votes (room_id);

-- Server-only cache of YouTube searches (quota is 10k units/day; a search costs 100).
create table public.youtube_search_cache (
  query text primary key,
  results jsonb not null,
  created_at timestamptz not null default now()
);

-- Server-only log used to rate-limit YouTube searches per guest.
create table public.youtube_search_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index youtube_search_events_user_idx on public.youtube_search_events (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.admin_login_attempts enable row level security;
alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.songs enable row level security;
alter table public.queue_items enable row level security;
alter table public.queue_singers enable row level security;
alter table public.reactions enable row level security;
alter table public.votes enable row level security;
alter table public.youtube_search_cache enable row level security;
alter table public.youtube_search_events enable row level security;

-- Helper predicates. SECURITY DEFINER so policies don't recurse into each other.
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

create function public.is_room_admin(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.rooms where id = p_room_id and admin_id = (select auth.uid())
  );
$$;

create function public.is_room_member(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.participants where room_id = p_room_id and user_id = (select auth.uid())
  );
$$;

create function public.can_see_room(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_room_admin(p_room_id) or public.is_room_member(p_room_id);
$$;

create policy "admins read own row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- admin_login_attempts, youtube_search_cache, youtube_search_events:
-- RLS on with no policies = server (service role) only.

create policy "room admin or member reads room" on public.rooms
  for select to authenticated using (public.can_see_room(id));

create policy "room admin or member reads participants" on public.participants
  for select to authenticated using (public.can_see_room(room_id));

create policy "authenticated reads library" on public.songs
  for select to authenticated using (true);

create policy "room admin or member reads queue" on public.queue_items
  for select to authenticated using (public.can_see_room(room_id));

create policy "room admin or member reads singers" on public.queue_singers
  for select to authenticated using (public.can_see_room(room_id));

create policy "room admin or member reads reactions" on public.reactions
  for select to authenticated using (public.can_see_room(room_id));

create policy "guest reads own votes" on public.votes
  for select to authenticated using (
    participant_id in (select id from public.participants where user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Grants (explicit: auto-grant is off)
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
grant select on public.admins, public.rooms, public.participants, public.songs,
  public.queue_items, public.queue_singers, public.reactions, public.votes
  to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create function public.err(p_message text)
returns void
language plpgsql
as $$
begin
  raise exception using message = p_message, errcode = 'P0001';
end;
$$;

create function public.allowed_guest_emojis()
returns text[]
language sql immutable
as $$
  select array['🎤','🦄','😎','🤩','🥳','🐱','🐶','🦊','🐼','🐸','🦁','👽','🤖','👻','🌵'];
$$;

create function public.allowed_reaction_emojis()
returns text[]
language sql immutable
as $$
  select array['🔥','🚀','🎉','🥳','❤️','👏','😍','🤩','💯','⭐','🙌','🎶','💃','🕺','👑'];
$$;

-- ---------------------------------------------------------------------------
-- Guest functions
-- ---------------------------------------------------------------------------

create function public.get_room_by_code(p_code text)
returns table (id uuid, code text, title text, status text)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.code, r.title, r.status
  from public.rooms r
  where r.code = upper(trim(p_code));
$$;

create function public.join_room(p_code text, p_name text, p_emoji text)
returns public.participants
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_row public.participants;
begin
  if v_uid is null then perform public.err('Sessão inválida. Recarregue a página.'); end if;

  select * into v_room from public.rooms where code = upper(trim(p_code));
  if not found then perform public.err('Sala não encontrada.'); end if;
  if v_room.status <> 'open' then perform public.err('Essa sala foi encerrada.'); end if;

  if char_length(v_name) < 1 or char_length(v_name) > 15 then
    perform public.err('O nome precisa ter de 1 a 15 caracteres.');
  end if;
  if v_name !~ '^[A-Za-z0-9 À-ÖØ-öø-ÿĀ-ž]+$' then
    perform public.err('Use só letras, números e espaços no nome.');
  end if;
  if not (p_emoji = any (public.allowed_guest_emojis())) then
    perform public.err('Escolha um dos emojis da lista.');
  end if;

  if exists (
    select 1 from public.participants
    where room_id = v_room.id and lower(name) = lower(v_name) and user_id <> v_uid
  ) then
    perform public.err('Já tem alguém com esse nome na sala. Escolha outro.');
  end if;

  insert into public.participants (room_id, user_id, name, emoji)
  values (v_room.id, v_uid, v_name, p_emoji)
  on conflict (room_id, user_id) do update set name = excluded.name, emoji = excluded.emoji
  returning * into v_row;

  return v_row;
exception
  when unique_violation then
    perform public.err('Já tem alguém com esse nome na sala. Escolha outro.');
    return null;
end;
$$;

create function public.request_song(p_room_id uuid, p_video_id text, p_co_singer_ids uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_me public.participants;
  v_song public.songs;
  v_co uuid[];
  v_item_id uuid;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if not found or v_room.status <> 'open' then perform public.err('Essa sala foi encerrada.'); end if;

  select * into v_me from public.participants where room_id = p_room_id and user_id = v_uid;
  if not found then perform public.err('Entre na festa antes de pedir músicas.'); end if;

  select * into v_song from public.songs where video_id = p_video_id;
  if not found then perform public.err('Música não encontrada na biblioteca.'); end if;
  if not v_song.embeddable then
    perform public.err('Esse vídeo não pode ser tocado aqui. Escolha outro.');
  end if;

  -- Serialize requests per participant so the limit of 3 can't be raced.
  perform 1 from public.participants where id = v_me.id for update;

  if (select count(*) from public.queue_items
      where room_id = p_room_id and requested_by = v_me.id and status = 'pending') >= 3 then
    perform public.err('Você já tem 3 músicas na fila. Espere uma delas tocar.');
  end if;

  if exists (select 1 from public.queue_items
             where room_id = p_room_id and video_id = p_video_id and status = 'pending') then
    perform public.err('Esse vídeo já está na fila.');
  end if;

  select coalesce(array_agg(distinct c), '{}') into v_co
  from unnest(coalesce(p_co_singer_ids, '{}')) as c
  where c <> v_me.id;

  if cardinality(v_co) > 3 then perform public.err('Convide no máximo 3 pessoas.'); end if;
  if (select count(*) from public.participants where room_id = p_room_id and id = any (v_co))
     <> cardinality(v_co) then
    perform public.err('Convidado não está na sala.');
  end if;

  insert into public.queue_items (room_id, video_id, requested_by)
  values (p_room_id, p_video_id, v_me.id)
  returning id into v_item_id;

  insert into public.queue_singers (queue_item_id, participant_id, room_id, is_requester)
  values (v_item_id, v_me.id, p_room_id, true);

  insert into public.queue_singers (queue_item_id, participant_id, room_id, is_requester)
  select v_item_id, c, p_room_id, false from unnest(v_co) as c;

  return v_item_id;
exception
  when unique_violation then
    perform public.err('Esse vídeo já está na fila.');
    return null;
end;
$$;

create function public.send_reaction(p_room_id uuid, p_emoji text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants;
  v_item public.queue_items;
  v_used integer;
begin
  select * into v_me from public.participants where room_id = p_room_id and user_id = auth.uid();
  if not found then perform public.err('Entre na festa primeiro.'); end if;

  if not (p_emoji = any (public.allowed_reaction_emojis())) then
    perform public.err('Reação inválida.');
  end if;

  select qi.* into v_item
  from public.rooms r join public.queue_items qi on qi.id = r.current_item_id
  where r.id = p_room_id and r.status = 'open';
  if not found or v_item.status <> 'playing' then
    perform public.err('Nenhuma música tocando agora.');
  end if;

  perform 1 from public.participants where id = v_me.id for update;
  select count(*) into v_used from public.reactions
  where queue_item_id = v_item.id and participant_id = v_me.id;
  if v_used >= 5 then perform public.err('Você já mandou 5 reações nessa música.'); end if;

  insert into public.reactions (room_id, queue_item_id, participant_id, emoji)
  values (p_room_id, v_item.id, v_me.id, p_emoji);

  return 4 - v_used;
end;
$$;

create function public.cast_vote(p_room_id uuid, p_queue_item_id uuid, p_score integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants;
  v_item public.queue_items;
begin
  select * into v_me from public.participants where room_id = p_room_id and user_id = auth.uid();
  if not found then perform public.err('Entre na festa primeiro.'); end if;

  if p_score is null or p_score < 1 or p_score > 10 then
    perform public.err('A nota vai de 1 a 10.');
  end if;

  select qi.* into v_item
  from public.rooms r join public.queue_items qi on qi.id = r.current_item_id
  where r.id = p_room_id and r.status = 'open';
  if not found or v_item.id <> p_queue_item_id or v_item.status not in ('playing', 'done') then
    perform public.err('A votação dessa música já fechou.');
  end if;

  if exists (select 1 from public.queue_singers
             where queue_item_id = v_item.id and participant_id = v_me.id) then
    perform public.err('Você não pode votar na sua própria música.');
  end if;

  insert into public.votes (queue_item_id, participant_id, room_id, score)
  values (v_item.id, v_me.id, p_room_id, p_score);

  update public.queue_items
  set vote_sum = vote_sum + p_score, vote_count = vote_count + 1
  where id = v_item.id;
exception
  when unique_violation then
    perform public.err('Você já votou nessa música.');
end;
$$;

-- Per-room ranking: only singers with at least one rated song. Votes from every
-- song a person sang are pooled (sum / count). Skipped, failed and unrated songs
-- don't count.
create function public.room_ranking(p_room_id uuid)
returns table (
  participant_id uuid,
  name text,
  emoji text,
  average numeric,
  songs_sung integer,
  ratings_received integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.can_see_room(p_room_id) then
    perform public.err('Sem acesso a essa sala.');
  end if;

  return query
  select p.id, p.name, p.emoji,
         sum(qi.vote_sum)::numeric / sum(qi.vote_count) as average,
         count(*)::integer as songs_sung,
         sum(qi.vote_count)::integer as ratings_received
  from public.queue_singers s
  join public.queue_items qi on qi.id = s.queue_item_id
  join public.participants p on p.id = s.participant_id
  where qi.room_id = p_room_id and qi.status = 'done' and qi.vote_count > 0
  group by p.id, p.name, p.emoji
  order by average desc, ratings_received desc, songs_sung desc, p.name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin (TV) functions
-- ---------------------------------------------------------------------------

create function public.create_room(p_title text)
returns public.rooms
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_code text;
  v_row public.rooms;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if not public.is_admin() then perform public.err('Acesso restrito ao administrador.'); end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    perform public.err('O título precisa ter de 1 a 60 caracteres.');
  end if;

  loop
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
    into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;

  insert into public.rooms (code, title, admin_id)
  values (v_code, v_title, auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

create function public.assert_room_admin(p_room_id uuid)
returns public.rooms
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id and admin_id = auth.uid() for update;
  if not found then perform public.err('Acesso restrito ao administrador da sala.'); end if;
  return v_room;
end;
$$;

-- Starts the next pending song unless one is already playing. Returns the
-- playing item id, or null when the queue is empty.
create function public.start_next(p_room_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms := public.assert_room_admin(p_room_id);
  v_next uuid;
begin
  if v_room.status <> 'open' then perform public.err('Essa sala foi encerrada.'); end if;

  if v_room.current_item_id is not null and exists (
    select 1 from public.queue_items where id = v_room.current_item_id and status = 'playing'
  ) then
    return v_room.current_item_id;
  end if;

  select id into v_next from public.queue_items
  where room_id = p_room_id and status = 'pending'
  order by position
  limit 1
  for update skip locked;

  if v_next is not null then
    update public.queue_items set status = 'playing', started_at = now() where id = v_next;
  end if;
  update public.rooms set current_item_id = v_next where id = p_room_id;
  return v_next;
end;
$$;

-- Ends the playing item. p_outcome: 'done' (finished, counts for ranking when it
-- has votes), 'skipped' (no score, no ranking) or 'failed' (couldn't play; the
-- requester's phone is notified via realtime).
create function public.end_item(p_queue_item_id uuid, p_outcome text)
returns public.queue_items
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.queue_items;
begin
  if p_outcome not in ('done', 'skipped', 'failed') then perform public.err('Ação inválida.'); end if;

  select * into v_item from public.queue_items where id = p_queue_item_id;
  if not found then perform public.err('Música não encontrada.'); end if;
  perform public.assert_room_admin(v_item.room_id);

  if v_item.status not in ('playing', 'pending') then
    return v_item;
  end if;

  update public.queue_items set status = p_outcome, ended_at = now()
  where id = p_queue_item_id
  returning * into v_item;

  -- Done songs stay current until the next starts so late votes still count.
  if p_outcome <> 'done' then
    update public.rooms set current_item_id = null
    where id = v_item.room_id and current_item_id = p_queue_item_id;
  end if;
  return v_item;
end;
$$;

create function public.reset_queue(p_room_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  perform public.assert_room_admin(p_room_id);
  update public.queue_items set status = 'removed', ended_at = now()
  where room_id = p_room_id and status = 'pending';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function public.close_room(p_room_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.assert_room_admin(p_room_id);
  update public.queue_items set status = 'removed', ended_at = now()
  where room_id = p_room_id and status = 'pending';
  update public.queue_items set status = 'done', ended_at = now()
  where room_id = p_room_id and status = 'playing';
  update public.rooms set status = 'closed', closed_at = now(), current_item_id = null
  where id = p_room_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Server-only functions (service role)
-- ---------------------------------------------------------------------------

-- Returns the lock state for a username; null locked_until means not locked.
create function public.admin_login_locked_until(p_username text)
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select locked_until from public.admin_login_attempts
  where username = lower(trim(p_username)) and locked_until > now();
$$;

-- Records a failed login. Locks the username for 15 minutes after 5 failures.
create function public.admin_login_failed(p_username text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.admin_login_attempts;
begin
  insert into public.admin_login_attempts (username, failed_count, last_failed_at)
  values (lower(trim(p_username)), 1, now())
  on conflict (username) do update set
    failed_count = case
      when public.admin_login_attempts.locked_until is not null
           and public.admin_login_attempts.locked_until <= now() then 1
      else public.admin_login_attempts.failed_count + 1 end,
    locked_until = case
      when public.admin_login_attempts.locked_until is not null
           and public.admin_login_attempts.locked_until <= now() then null
      else public.admin_login_attempts.locked_until end,
    last_failed_at = now()
  returning * into v_row;

  if v_row.failed_count >= 5 then
    update public.admin_login_attempts
    set locked_until = now() + interval '15 minutes', failed_count = 0
    where username = v_row.username
    returning * into v_row;
  end if;
  return v_row.locked_until;
end;
$$;

create function public.admin_login_succeeded(p_username text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.admin_login_attempts where username = lower(trim(p_username));
$$;

create function public.keepalive()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.rooms where status = 'open';
$$;

-- ---------------------------------------------------------------------------
-- Function grants. Postgres grants EXECUTE to PUBLIC by default: revoke it.
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_admin(),
  public.is_room_admin(uuid),
  public.is_room_member(uuid),
  public.can_see_room(uuid),
  public.get_room_by_code(text),
  public.join_room(text, text, text),
  public.request_song(uuid, text, uuid[]),
  public.send_reaction(uuid, text),
  public.cast_vote(uuid, uuid, integer),
  public.room_ranking(uuid),
  public.create_room(text),
  public.start_next(uuid),
  public.end_item(uuid, text),
  public.reset_queue(uuid),
  public.close_room(uuid)
  to authenticated;

grant execute on all functions in schema public to service_role;

alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.rooms, public.participants, public.queue_items, public.queue_singers, public.reactions;
