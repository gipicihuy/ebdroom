begin;

-- Revoke public and member access from unused nobar_* tables without deleting data.
revoke all on table public.nobar_rooms from anon, authenticated;
revoke all on table public.nobar_queue from anon, authenticated;
revoke all on table public.nobar_messages from anon, authenticated;

drop policy if exists "Nobar rooms viewable by everyone" on public.nobar_rooms;
drop policy if exists "Host can create nobar room" on public.nobar_rooms;
drop policy if exists "Host can update own nobar room" on public.nobar_rooms;
drop policy if exists "Host can delete own nobar room" on public.nobar_rooms;

drop policy if exists "Nobar queue viewable by everyone" on public.nobar_queue;
drop policy if exists "Authenticated users can request video" on public.nobar_queue;
drop policy if exists "Only host can update nobar queue" on public.nobar_queue;
drop policy if exists "Only host can delete nobar queue" on public.nobar_queue;

drop policy if exists "Nobar messages viewable by everyone" on public.nobar_messages;
drop policy if exists "Authenticated users can send nobar message" on public.nobar_messages;
drop policy if exists "Sender or host can delete nobar message" on public.nobar_messages;

do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nobar_rooms') then
    alter publication supabase_realtime drop table public.nobar_rooms;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nobar_queue') then
    alter publication supabase_realtime drop table public.nobar_queue;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nobar_messages') then
    alter publication supabase_realtime drop table public.nobar_messages;
  end if;
end $$;

commit;
