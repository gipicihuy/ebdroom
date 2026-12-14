-- ============================================================
-- EBD Room - Fitur Nobar (Nonton Bareng YouTube)
-- Idempotent SQL Migration untuk Supabase SQL Editor
-- ============================================================

-- 1. Tabel ruang nobar
create table if not exists public.nobar_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  state jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  is_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nobar_rooms_host_active_idx
  on public.nobar_rooms (host_id, is_active, created_at desc);

-- 2. Tabel antrian video YouTube per ruang
create table if not exists public.nobar_queue (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.nobar_rooms(id) on delete cascade,
  video_id text not null check (video_id ~ '^[a-zA-Z0-9_-]{11}$'),
  title text not null default 'Video YouTube' check (char_length(title) <= 200),
  requested_by uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'played', 'rejected')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists nobar_queue_room_pos_idx
  on public.nobar_queue (room_id, status, position, created_at);

-- 3. Tabel obrolan ruang nobar
create table if not exists public.nobar_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.nobar_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  reply_to uuid references public.nobar_messages(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists nobar_messages_room_created_idx
  on public.nobar_messages (room_id, created_at asc);

-- 4. Trigger updated_at otomatis untuk nobar_rooms
create or replace function public.nobar_set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists nobar_rooms_updated_at_trg on public.nobar_rooms;
create trigger nobar_rooms_updated_at_trg
  before update on public.nobar_rooms
  for each row execute function public.nobar_set_updated_at();

-- 5. RPC waktu server untuk kompensasi selisih jam client vs server
create or replace function public.nobar_server_time()
returns timestamptz
language sql
stable
security definer
as $$
  select now();
$$;

grant execute on function public.nobar_server_time() to anon, authenticated;

-- 6. Row Level Security (RLS)
alter table public.nobar_rooms enable row level security;
alter table public.nobar_queue enable row level security;
alter table public.nobar_messages enable row level security;

-- Policy: nobar_rooms
drop policy if exists "Nobar rooms viewable by authenticated" on public.nobar_rooms;
drop policy if exists "Nobar rooms viewable by everyone" on public.nobar_rooms;
create policy "Nobar rooms viewable by everyone"
  on public.nobar_rooms for select
  using (true);

drop policy if exists "Host can create nobar room" on public.nobar_rooms;
create policy "Host can create nobar room"
  on public.nobar_rooms for insert
  to authenticated
  with check (auth.uid() = host_id);

drop policy if exists "Host can update own nobar room" on public.nobar_rooms;
create policy "Host can update own nobar room"
  on public.nobar_rooms for update
  to authenticated
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

drop policy if exists "Host can delete own nobar room" on public.nobar_rooms;
create policy "Host can delete own nobar room"
  on public.nobar_rooms for delete
  to authenticated
  using (auth.uid() = host_id);

-- Policy: nobar_queue
drop policy if exists "Nobar queue viewable by everyone" on public.nobar_queue;
create policy "Nobar queue viewable by everyone"
  on public.nobar_queue for select
  using (true);

drop policy if exists "Authenticated users can request video" on public.nobar_queue;
create policy "Authenticated users can request video"
  on public.nobar_queue for insert
  to authenticated
  with check (
    auth.uid() = requested_by
    and exists (
      select 1 from public.nobar_rooms r
      where r.id = room_id and r.is_active = true
        and (r.is_locked = false or r.host_id = auth.uid())
    )
  );

drop policy if exists "Only host can update nobar queue" on public.nobar_queue;
create policy "Only host can update nobar queue"
  on public.nobar_queue for update
  to authenticated
  using (
    exists (
      select 1 from public.nobar_rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

drop policy if exists "Only host can delete nobar queue" on public.nobar_queue;
create policy "Only host can delete nobar queue"
  on public.nobar_queue for delete
  to authenticated
  using (
    exists (
      select 1 from public.nobar_rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

-- Policy: nobar_messages
drop policy if exists "Nobar messages viewable by everyone" on public.nobar_messages;
create policy "Nobar messages viewable by everyone"
  on public.nobar_messages for select
  using (true);

drop policy if exists "Authenticated users can send nobar message" on public.nobar_messages;
create policy "Authenticated users can send nobar message"
  on public.nobar_messages for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.nobar_rooms r
      where r.id = room_id and r.is_active = true
    )
  );

drop policy if exists "Sender or host can delete nobar message" on public.nobar_messages;
create policy "Sender or host can delete nobar message"
  on public.nobar_messages for delete
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.nobar_rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

-- 7. Publikasi Supabase Realtime (aman dijalankan berulang)
do $$
declare
  tbl text;
begin
  foreach tbl in array array['nobar_rooms', 'nobar_queue', 'nobar_messages'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

-- 8. Pembersihan ruang lama yang tidak aktif (opsional via pg_cron)
create or replace function public.cleanup_inactive_nobar_rooms()
returns integer
language plpgsql
security definer
as $$
declare
  deleted_count integer;
begin
  delete from public.nobar_rooms
  where (is_active = false and updated_at < now() - interval '24 hours')
     or (is_active = true and updated_at < now() - interval '7 days');
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- Contoh jadwal pg_cron (aktifkan ekstensi pg_cron terlebih dahulu jika ingin otomatis):
-- select cron.schedule('cleanup-nobar-rooms', '0 */6 * * *', $$select public.cleanup_inactive_nobar_rooms();$$);
