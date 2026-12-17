begin;

create schema ebd_share_private;
revoke all on schema ebd_share_private from public;
grant usage on schema ebd_share_private to anon, authenticated;

create table ebd_share_private.message_previews (
  message_id uuid primary key references public.messages(id) on delete cascade,
  author_id uuid not null,
  token uuid not null default gen_random_uuid(),
  text_hash bytea not null,
  expires_at timestamptz not null default (now() + interval '30 days')
);

alter table ebd_share_private.message_previews enable row level security;
revoke all on ebd_share_private.message_previews from public, anon, authenticated;

create function ebd_share_private.create_preview(target_message uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  insert into ebd_share_private.message_previews as existing (message_id, author_id, text_hash)
  select m.id, m.user_id, pg_catalog.sha256(pg_catalog.convert_to(m.text, 'UTF8'))
  from public.messages m
  join auth.users u on u.id = m.user_id
  where m.id = target_message
    and m.user_id = (select auth.uid())
    and (u.banned_until is null or u.banned_until <= now())
    and m.deleted is not true
    and m.text ~ '[^[:space:]]'
  on conflict (message_id) do update
    set author_id = excluded.author_id,
        token = case
          when existing.expires_at > now()
            and existing.author_id = excluded.author_id
            and existing.text_hash = excluded.text_hash
          then existing.token
          else excluded.token
        end,
        text_hash = excluded.text_hash,
        expires_at = excluded.expires_at
  returning token;
$$;

create function ebd_share_private.read_preview(target_message uuid, requested_token uuid)
returns table (display_name text, excerpt text)
language sql
stable
security definer
set search_path = ''
as $$
  select left(clean.display_name, 50),
         case when length(clean.excerpt) > 180 then left(clean.excerpt, 179) || '…' else clean.excerpt end
  from ebd_share_private.message_previews s
  join public.messages m on m.id = s.message_id and m.user_id = s.author_id
  join auth.users u on u.id = s.author_id
  left join public.profiles p on p.id = s.author_id
  cross join lateral (
    select trim(regexp_replace(coalesce(nullif(p.display_name, ''), m.user_name),
      '[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}', '[email]', 'gi')) as display_name,
      trim(regexp_replace(regexp_replace(m.text,
        '[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}', '[email]', 'gi'),
        '[[:space:]]+', ' ', 'g')) as excerpt
  ) clean
  where s.message_id = target_message
    and s.token = requested_token
    and s.expires_at > now()
    and m.deleted is not true
    and (u.banned_until is null or u.banned_until <= now())
    and s.text_hash = pg_catalog.sha256(pg_catalog.convert_to(m.text, 'UTF8'));
$$;

-- Keep elevated implementations outside the exposed API schema.
create function public.create_message_preview(message_id uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select ebd_share_private.create_preview(message_id);
$$;

create function public.read_message_preview(message_id uuid, preview_token uuid)
returns table (display_name text, excerpt text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from ebd_share_private.read_preview(message_id, preview_token);
$$;

revoke all on function ebd_share_private.create_preview(uuid) from public, anon, authenticated;
revoke all on function ebd_share_private.read_preview(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_message_preview(uuid) from public, anon, authenticated;
revoke all on function public.read_message_preview(uuid, uuid) from public, anon, authenticated;

grant execute on function ebd_share_private.create_preview(uuid) to authenticated;
grant execute on function ebd_share_private.read_preview(uuid, uuid) to anon, authenticated;
grant execute on function public.create_message_preview(uuid) to authenticated;
grant execute on function public.read_message_preview(uuid, uuid) to anon, authenticated;

commit;
