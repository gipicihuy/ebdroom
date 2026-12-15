begin;

-- Retire both legacy shared-key entry points in the same transaction.
drop function if exists public.vip_manage(text, text, uuid, text);
drop function if exists public.vip_manage(text, text, uuid, text, text);

create or replace function public.vip_manage_owner(
  p_action text,
  p_user uuid default null,
  p_title text default 'ADMIN',
  p_style text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid
     or not exists (
       select 1 from auth.users u
       where u.id = auth.uid()
         and (u.banned_until is null or u.banned_until <= now())
     ) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  if p_action = 'add' then
    if p_user is null or char_length(coalesce(p_style, '')) > 50000 then
      raise exception 'data VIP tidak valid' using errcode = '22023';
    end if;
    insert into public.vip_users (user_id, title, card_style)
    values (
      p_user,
      left(upper(coalesce(nullif(btrim(p_title), ''), 'ADMIN')), 32),
      nullif(btrim(p_style), '')
    )
    on conflict (user_id) do update
    set title = excluded.title, card_style = excluded.card_style;
  elsif p_action = 'remove' then
    if p_user is null then
      raise exception 'user id kosong' using errcode = '22023';
    end if;
    delete from public.vip_users where user_id = p_user;
  elsif p_action is distinct from 'list' then
    raise exception 'aksi tidak dikenal' using errcode = '22023';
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
    from public.vip_users v left join public.profiles p on p.id = v.user_id
  );
end;
$$;

revoke all on function public.vip_manage_owner(text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.vip_manage_owner(text, uuid, text, text)
  to authenticated;

commit;
