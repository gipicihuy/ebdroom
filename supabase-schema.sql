-- ============================================================
-- Schema migrasi Firebase (Auth + Realtime DB) -> Supabase
-- Jalankan ini di Supabase Dashboard > SQL Editor
-- ============================================================

-- 1. Tabel profil user (menggantikan displayName/photoURL Firebase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  email text,
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are viewable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create profile row saat user baru daftar
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Tabel pesan chat (menggantikan node "chat" di Realtime DB)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  user_name text,
  email text,
  photo_url text,
  text text default '',
  file_url text,
  file_name text,
  file_type text,
  reply_to jsonb,
  deleted boolean default false,
  created_at timestamptz default now()
);

create index if not exists messages_created_at_idx on public.messages (created_at);
create index if not exists messages_user_id_idx on public.messages (user_id);

alter table public.messages enable row level security;

create policy "Messages are viewable by everyone (login required in app)"
  on public.messages for select
  using (true);

create policy "Authenticated users can insert their own messages"
  on public.messages for insert
  with check (auth.uid() = user_id);

create policy "Users can update (soft-delete) their own messages"
  on public.messages for update
  using (auth.uid() = user_id);

-- 3. Tabel status "sedang mengetik" (menggantikan node "typing")
create table if not exists public.typing_status (
  user_id uuid primary key references auth.users(id) on delete cascade,
  user_name text,
  typing boolean default false,
  updated_at timestamptz default now()
);

alter table public.typing_status enable row level security;

create policy "Typing status viewable by everyone"
  on public.typing_status for select
  using (true);

create policy "Users can upsert their own typing status"
  on public.typing_status for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own typing status"
  on public.typing_status for update
  using (auth.uid() = user_id);

-- 4. Aktifkan Realtime buat kedua tabel (biar bisa subscribe INSERT/UPDATE)
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.typing_status;

-- 5. Storage buckets (kalau belum ada dari sebelumnya)
insert into storage.buckets (id, name, public)
values ('chat-files', 'chat-files', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('chat-avatars', 'chat-avatars', true)
on conflict (id) do nothing;

create policy "Public read chat-files"
  on storage.objects for select
  using (bucket_id = 'chat-files');

create policy "Authenticated upload chat-files"
  on storage.objects for insert
  with check (bucket_id = 'chat-files' and auth.role() = 'authenticated');

create policy "Public read chat-avatars"
  on storage.objects for select
  using (bucket_id = 'chat-avatars');

create policy "Authenticated upload chat-avatars"
  on storage.objects for insert
  with check (bucket_id = 'chat-avatars' and auth.role() = 'authenticated');

-- Bio profil (maks 150 karakter), banner background & lagu favorit profil. Aman dijalanin ulang.
alter table public.profiles add column if not exists bio text check (char_length(bio) <= 150);
alter table public.profiles add column if not exists banner_url text;
alter table public.profiles add column if not exists banner_dim integer default 60;
alter table public.profiles add column if not exists song_url text;
alter table public.profiles add column if not exists song_title text;

-- VIP / title spesial & custom card per user ID. Aman dijalanin ulang.
create table if not exists public.vip_users (
  user_id uuid primary key,
  title text not null default 'ADMIN',
  card_style text,
  created_at timestamptz default now()
);
alter table public.vip_users add column if not exists card_style text;
alter table public.vip_users drop constraint if exists vip_users_title_check;
alter table public.vip_users add constraint vip_users_title_check check (char_length(title) between 1 and 32);
alter table public.vip_users enable row level security;
drop policy if exists "VIP viewable by everyone" on public.vip_users;
create policy "VIP viewable by everyone" on public.vip_users for select using (true);
-- Gak ada policy insert/update/delete: nulis cuma lewat fungsi vip_manage di bawah.

create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets (name, value) values ('vip_key', 'GANTI_KEY_RAHASIA')
  on conflict (name) do update set value = excluded.value;

-- Drop function lama dulu agar Postgres mengizinkan penambahan default parameter baru
drop function if exists public.vip_manage(text, text, uuid, text);
drop function if exists public.vip_manage(text, text, uuid, text, text);

create or replace function public.vip_manage(
  p_key text,
  p_action text,
  p_user uuid default null,
  p_title text default 'ADMIN',
  p_style text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_key is null or not exists (select 1 from app_secrets where name = 'vip_key' and value = p_key) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_action = 'add' then
    if p_user is null then raise exception 'user id kosong' using errcode = '22023'; end if;
    insert into vip_users (user_id, title, card_style)
    values (
      p_user,
      upper(coalesce(nullif(trim(p_title), ''), 'ADMIN')),
      nullif(trim(p_style), '')
    )
    on conflict (user_id) do update set
      title = excluded.title,
      card_style = excluded.card_style;
  elsif p_action = 'remove' then
    delete from vip_users where user_id = p_user;
  elsif p_action <> 'list' then
    raise exception 'aksi gak dikenal' using errcode = '22023';
  end if;
  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', v.user_id,
          'title', v.title,
          'style', coalesce(v.card_style, ''),
          'name', p.display_name
        ) order by v.created_at
      ),
      '[]'::jsonb
    )
    from vip_users v left join profiles p on p.id = v.user_id
  );
end;
$$;
revoke all on function public.vip_manage(text, text, uuid, text, text) from public;
grant execute on function public.vip_manage(text, text, uuid, text, text) to anon, authenticated;
-- Kompatibilitas fungsi signature lama (4 argumen)
create or replace function public.vip_manage(p_key text, p_action text, p_user uuid, p_title text)
returns jsonb language sql security definer as $$
  select public.vip_manage(p_key, p_action, p_user, p_title, null::text);
$$;
revoke all on function public.vip_manage(text, text, uuid, text) from public;
grant execute on function public.vip_manage(text, text, uuid, text) to anon, authenticated;

insert into public.vip_users (user_id, title) values
  ('e3fe4a8e-e4d4-422f-bae3-8d5ac822270c', 'ADMIN'),
  ('a48d2c9c-c5b0-446a-bdae-cb5c17b49b07', 'ADMIN')
on conflict (user_id) do nothing;

alter table public.messages add column if not exists edited_at timestamptz;

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz default now(),
  unique (message_id, user_id, emoji)
);

create index if not exists message_reactions_msg_idx on public.message_reactions (message_id);

alter table public.message_reactions enable row level security;

drop policy if exists "Reactions viewable by everyone" on public.message_reactions;
create policy "Reactions viewable by everyone"
  on public.message_reactions for select
  using (true);

drop policy if exists "Users can insert their own reactions" on public.message_reactions;
create policy "Users can insert their own reactions"
  on public.message_reactions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own reactions" on public.message_reactions;
create policy "Users can delete their own reactions"
  on public.message_reactions for delete
  using (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.message_reactions;
exception
  when duplicate_object then null;
end $$;

create table if not exists public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  is_public boolean not null default false,
  created_at timestamptz default now()
);

alter table public.sticker_packs enable row level security;

drop policy if exists "Sticker packs viewable if public or owned" on public.sticker_packs;
create policy "Sticker packs viewable if public or owned"
  on public.sticker_packs for select
  using (is_public or auth.uid() = owner_id);

drop policy if exists "Users can create their own sticker packs" on public.sticker_packs;
create policy "Users can create their own sticker packs"
  on public.sticker_packs for insert
  with check (auth.uid() = owner_id);

drop policy if exists "Users can update their own sticker packs" on public.sticker_packs;
create policy "Users can update their own sticker packs"
  on public.sticker_packs for update
  using (auth.uid() = owner_id);

drop policy if exists "Users can delete their own sticker packs" on public.sticker_packs;
create policy "Users can delete their own sticker packs"
  on public.sticker_packs for delete
  using (auth.uid() = owner_id);

create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.sticker_packs(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  created_at timestamptz default now()
);

create index if not exists stickers_pack_idx on public.stickers (pack_id);

create or replace function public.enforce_sticker_pack_limit()
returns trigger as $$
begin
  if (select count(*) from public.stickers where pack_id = new.pack_id) >= 30 then
    raise exception 'pack limit reached' using errcode = '22023';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists check_sticker_pack_limit on public.stickers;
create trigger check_sticker_pack_limit
  before insert on public.stickers
  for each row execute procedure public.enforce_sticker_pack_limit();

alter table public.stickers enable row level security;

drop policy if exists "Stickers viewable if pack is public or owned" on public.stickers;
create policy "Stickers viewable if pack is public or owned"
  on public.stickers for select
  using (
    exists (
      select 1 from public.sticker_packs p
      where p.id = pack_id and (p.is_public or p.owner_id = auth.uid())
    )
  );

drop policy if exists "Users can insert stickers into own packs" on public.stickers;
create policy "Users can insert stickers into own packs"
  on public.stickers for insert
  with check (
    auth.uid() = owner_id
    and exists (
      select 1 from public.sticker_packs p
      where p.id = pack_id and p.owner_id = auth.uid()
    )
  );

drop policy if exists "Users can update their own stickers" on public.stickers;
create policy "Users can update their own stickers"
  on public.stickers for update
  using (auth.uid() = owner_id);

drop policy if exists "Users can delete their own stickers" on public.stickers;
create policy "Users can delete their own stickers"
  on public.stickers for delete
  using (auth.uid() = owner_id);

create table if not exists public.user_stickers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sticker_url text,
  pack_id uuid references public.sticker_packs(id) on delete cascade,
  kind text not null check (kind in ('favorite', 'recent', 'pack')),
  updated_at timestamptz default now()
);

create unique index if not exists user_stickers_fav_rec_idx
  on public.user_stickers (user_id, kind, sticker_url)
  where sticker_url is not null;

create unique index if not exists user_stickers_pack_idx
  on public.user_stickers (user_id, kind, pack_id)
  where pack_id is not null;

alter table public.user_stickers enable row level security;

drop policy if exists "Users can view own user_stickers" on public.user_stickers;
create policy "Users can view own user_stickers"
  on public.user_stickers for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own user_stickers" on public.user_stickers;
create policy "Users can insert own user_stickers"
  on public.user_stickers for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own user_stickers" on public.user_stickers;
create policy "Users can update own user_stickers"
  on public.user_stickers for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own user_stickers" on public.user_stickers;
create policy "Users can delete own user_stickers"
  on public.user_stickers for delete
  using (auth.uid() = user_id);

create table if not exists public.user_read_status (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  last_read_message_id uuid references public.messages(id) on delete set null,
  updated_at timestamptz default now()
);

alter table public.user_read_status enable row level security;

drop policy if exists "Users can view own read status" on public.user_read_status;
create policy "Users can view own read status"
  on public.user_read_status for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own read status" on public.user_read_status;
create policy "Users can insert own read status"
  on public.user_read_status for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own read status" on public.user_read_status;
create policy "Users can update own read status"
  on public.user_read_status for update
  using (auth.uid() = user_id);

drop index if exists public.profiles_display_name_unique_idx;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add column if not exists username text;

with cleaned as (
  select
    id,
    case
      when char_length(c) < 3 then left('user_' || c, 20)
      else left(c, 20)
    end as base_name
  from (
    select
      id,
      lower(regexp_replace(
        regexp_replace(
          regexp_replace(btrim(coalesce(username, display_name, split_part(email, '@', 1), '')), '\s+', '_', 'g'),
          '[^a-zA-Z0-9._]', '', 'g'
        ),
        '^[._]+|[._]+$', '', 'g'
      )) as c
    from public.profiles
  ) s
),
dedup as (
  select
    id,
    case
      when row_number() over (partition by base_name order by id) = 1
        then base_name
      else left(base_name, 15) || '_' || left(replace(id::text, '-', ''), 4)
    end as final_name
  from cleaned
)
update public.profiles p
set username = d.final_name
from dedup d
where p.id = d.id
  and (p.username is null or p.username is distinct from d.final_name);

create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null and btrim(username) <> '';

alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9](?:[a-z0-9._]{1,18}[a-z0-9])?$');

create or replace function public.handle_new_user()
returns trigger as $$
declare
  base_name text;
  final_name text;
begin
  base_name := left(
    lower(regexp_replace(
      regexp_replace(
        regexp_replace(btrim(coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'user')), '\s+', '_', 'g'),
        '[^a-zA-Z0-9._]', '', 'g'
      ),
      '^[._]+|[._]+$', '', 'g'
    )),
    20
  );
  if char_length(base_name) < 3 then
    base_name := left('user_' || base_name, 20);
  end if;
  final_name := base_name;
  if exists (select 1 from public.profiles where lower(username) = lower(final_name)) then
    final_name := left(base_name, 15) || '_' || left(replace(new.id::text, '-', ''), 4);
  end if;
  insert into public.profiles (id, display_name, username, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', final_name), final_name, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

alter table public.messages add column if not exists pinned_at timestamptz;
alter table public.messages add column if not exists pinned_by uuid references auth.users(id) on delete set null;

create index if not exists messages_pinned_at_idx on public.messages (pinned_at) where pinned_at is not null;

drop policy if exists "Users can update (soft-delete) their own messages" on public.messages;
drop policy if exists "Users can update own or pin messages" on public.messages;
create policy "Users can update own or pin messages"
  on public.messages for update
  using (auth.uid() = user_id or auth.uid() = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid)
  with check (auth.uid() = user_id or auth.uid() = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid);

alter table public.messages add column if not exists pin_slot smallint;

-- Keep existing pins and give any older rows deterministic slots.
with ranked as (
  select id, row_number() over (order by pinned_at, id) as slot
  from public.messages
  where pinned_at is not null and deleted is not true
)
update public.messages as messages
set pin_slot = ranked.slot
from ranked
where messages.id = ranked.id and messages.pin_slot is null;

alter table public.messages drop constraint if exists messages_pin_slot_check;
alter table public.messages add constraint messages_pin_slot_check check (
  ((pinned_at is null or deleted is true) and pin_slot is null) or
  (pinned_at is not null and deleted is not true and pin_slot is not null and pin_slot between 1 and 3)
);
create unique index if not exists messages_pin_slot_unique on public.messages (pin_slot);

create or replace function public.enforce_message_pin_permission()
returns trigger as $$
declare
  pin_changed boolean;
  can_pin boolean := auth.uid() is not distinct from 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid
    or coalesce(current_setting('role', true), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    pin_changed := new.pinned_at is not null or new.pinned_by is not null or new.pin_slot is not null;
  else
    pin_changed := new.pinned_at is distinct from old.pinned_at
      or new.pinned_by is distinct from old.pinned_by
      or new.pin_slot is distinct from old.pin_slot;
    if auth.uid() is distinct from old.user_id and current_setting('role', true) <> 'service_role' then
      if (new.text is distinct from old.text and not new.deleted) or (new.edited_at is distinct from old.edited_at) then
        raise exception 'cannot edit another user message' using errcode = '42501';
      end if;
    end if;
  end if;

  if pin_changed and not can_pin then
    raise exception 'unauthorized pin update' using errcode = '42501';
  end if;

  if new.deleted or new.pinned_at is null then
    new.pinned_at := null;
    new.pinned_by := null;
    new.pin_slot := null;
  elsif pin_changed then
    if tg_op = 'UPDATE' and old.pinned_at is not null then
      new.pinned_at := old.pinned_at;
      new.pinned_by := old.pinned_by;
      new.pin_slot := old.pin_slot;
    else
      perform pg_advisory_xact_lock(198026, 3);
      select candidate into new.pin_slot
      from generate_series(1, 3) as candidate
      where not exists (select 1 from public.messages where pin_slot = candidate)
      order by candidate limit 1;

      if new.pin_slot is null then
        raise exception 'Maksimal tiga pesan tersemat.' using errcode = 'P0001';
      end if;
      new.pinned_at := clock_timestamp();
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists check_message_pin_permission on public.messages;
create trigger check_message_pin_permission
  before insert or update on public.messages
  for each row execute procedure public.enforce_message_pin_permission();

-- Status online & terakhir dilihat (presence.js)
alter table public.profiles add column if not exists last_seen timestamptz;

-- 1 user = 1 reaksi per pesan (ganti reaksi = hapus yang lama). Aman dijalankan ulang.
delete from public.message_reactions a
  using public.message_reactions b
  where a.message_id = b.message_id
    and a.user_id = b.user_id
    and (a.created_at, a.id) < (b.created_at, b.id);

create unique index if not exists message_reactions_one_per_user_idx
  on public.message_reactions (message_id, user_id);

alter table public.profiles add column if not exists is_verified boolean not null default false;

drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can update own or verify profiles" on public.profiles;
create policy "Users can update own or verify profiles"
  on public.profiles for update
  using (auth.uid() = id or auth.uid() = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid)
  with check (auth.uid() = id or auth.uid() = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid);

create or replace function public.enforce_profile_verified_permission()
returns trigger as $$
begin
  if auth.uid() is null
     or current_setting('role', true) in ('service_role', 'postgres', 'supabase_admin')
     or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(new.is_verified, false) = true
       and auth.uid() is distinct from 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid then
      raise exception 'unauthorized verified insert' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.is_verified is distinct from old.is_verified then
    if auth.uid() is distinct from 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid then
      raise exception 'unauthorized verified update' using errcode = '42501';
    end if;
  end if;

  if auth.uid() is distinct from old.id then
    if (new.display_name is distinct from old.display_name)
       or (new.username is distinct from old.username)
       or (new.avatar_url is distinct from old.avatar_url)
       or (new.email is distinct from old.email)
       or (new.bio is distinct from old.bio)
       or (new.banner_url is distinct from old.banner_url)
       or (new.banner_dim is distinct from old.banner_dim)
       or (new.song_url is distinct from old.song_url)
       or (new.song_title is distinct from old.song_title)
       or (new.last_seen is distinct from old.last_seen) then
      raise exception 'cannot edit another user profile' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$ language plpgsql security invoker set search_path = public;

drop trigger if exists check_profile_verified_permission on public.profiles;
create trigger check_profile_verified_permission
  before insert or update on public.profiles
  for each row execute procedure public.enforce_profile_verified_permission();

do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception
  when duplicate_object then null;
end $$;

create index if not exists messages_unread_idx
  on public.messages (created_at, user_id)
  where deleted = false;

create index if not exists user_read_status_msg_idx
  on public.user_read_status (last_read_message_id);

drop policy if exists "Users can update own read status" on public.user_read_status;
create policy "Users can update own read status"
  on public.user_read_status for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.enforce_user_read_status_monotonic()
returns trigger as $$
begin
  if tg_op = 'UPDATE' and new.last_read_at < old.last_read_at then
    new.last_read_at := old.last_read_at;
    new.last_read_message_id := old.last_read_message_id;
  end if;
  new.updated_at := now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists check_user_read_status_monotonic on public.user_read_status;
create trigger check_user_read_status_monotonic
  before insert or update on public.user_read_status
  for each row execute procedure public.enforce_user_read_status_monotonic();

do $$
begin
  alter publication supabase_realtime add table public.user_read_status;
exception
  when duplicate_object then null;
end $$;
