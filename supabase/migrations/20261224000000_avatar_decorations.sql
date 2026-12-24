-- Global cosmetic catalogue. No VIP or verification privileges are implied.
begin;
create table if not exists public.avatar_decorations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  frame_id text not null default 'none' constraint avatar_decorations_frame_check
    check (frame_id in ('none', 'orbit', 'sakura', 'ember', 'aurora', 'luna'))
);
alter table public.avatar_decorations enable row level security;
revoke all on public.avatar_decorations from public, anon, authenticated;
grant select, insert, update on public.avatar_decorations to authenticated;
drop policy if exists avatar_decorations_read on public.avatar_decorations;
create policy avatar_decorations_read on public.avatar_decorations
  for select to authenticated using (true);
drop policy if exists avatar_decorations_insert_own on public.avatar_decorations;
create policy avatar_decorations_insert_own on public.avatar_decorations
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists avatar_decorations_update_own on public.avatar_decorations;
create policy avatar_decorations_update_own on public.avatar_decorations
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
       and schemaname = 'public' and tablename = 'avatar_decorations') then
    alter publication supabase_realtime add table public.avatar_decorations;
  end if;
end $$;
commit;
