begin;

-- 1. Block anon reads on chat, profiles, and supporting tables
revoke all on table public.profiles from anon;
revoke all on table public.messages from anon;
revoke all on table public.typing_status from anon;
revoke all on table public.message_reactions from anon;
revoke all on table public.vip_users from anon;
revoke all on table public.user_read_status from anon;

-- 2. Restrict SELECT RLS policies to authenticated members
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
drop policy if exists "Profiles viewable by authenticated users" on public.profiles;
create policy "Profiles viewable by authenticated users"
  on public.profiles for select
  using (auth.role() = 'authenticated');

drop policy if exists "Messages are viewable by everyone (login required in app)" on public.messages;
drop policy if exists "Messages viewable by authenticated users" on public.messages;
create policy "Messages viewable by authenticated users"
  on public.messages for select
  using (auth.role() = 'authenticated');

drop policy if exists "Typing status viewable by everyone" on public.typing_status;
drop policy if exists "Typing status viewable by authenticated users" on public.typing_status;
create policy "Typing status viewable by authenticated users"
  on public.typing_status for select
  using (auth.role() = 'authenticated');

drop policy if exists "Reactions viewable by everyone" on public.message_reactions;
drop policy if exists "Reactions viewable by authenticated users" on public.message_reactions;
create policy "Reactions viewable by authenticated users"
  on public.message_reactions for select
  using (auth.role() = 'authenticated');

drop policy if exists "VIP viewable by everyone" on public.vip_users;
drop policy if exists "VIP viewable by authenticated users" on public.vip_users;
create policy "VIP viewable by authenticated users"
  on public.vip_users for select
  using (auth.role() = 'authenticated');

-- 3. Column-level SELECT grants: exclude email from shared reads
revoke select on public.profiles from authenticated;
grant select (
  id,
  display_name,
  username,
  avatar_url,
  bio,
  banner_url,
  banner_dim,
  song_url,
  song_title,
  last_seen,
  is_verified,
  updated_at
) on public.profiles to authenticated;

revoke select on public.messages from authenticated;
grant select (
  id,
  user_id,
  user_name,
  photo_url,
  text,
  file_url,
  file_name,
  file_type,
  reply_to,
  deleted,
  edited_at,
  pinned_at,
  pinned_by,
  pin_slot,
  created_at
) on public.messages to authenticated;

-- 4. Owner-only RPC when the signed-in user needs their own email column
create or replace function public.get_my_profile()
returns table (
  id uuid,
  display_name text,
  username text,
  avatar_url text,
  email text,
  bio text,
  banner_url text,
  banner_dim integer,
  song_url text,
  song_title text,
  last_seen timestamptz,
  is_verified boolean,
  updated_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    p.id,
    p.display_name,
    p.username,
    p.avatar_url,
    p.email,
    p.bio,
    p.banner_url,
    p.banner_dim,
    p.song_url,
    p.song_title,
    p.last_seen,
    p.is_verified,
    p.updated_at
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;

commit;
