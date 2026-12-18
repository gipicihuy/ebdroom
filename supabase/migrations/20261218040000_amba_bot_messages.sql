begin;

create or replace function public.send_amba_bot_message(
  p_text text,
  p_file_url text default null,
  p_file_name text default null,
  p_file_type text default null,
  p_reply_to jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_msg_id uuid;
begin
  if v_caller is null or not exists (
    select 1 from auth.users u
    where u.id = v_caller
      and (u.banned_until is null or u.banned_until <= v_now)
  ) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if not ebd_private.consume_message_rate(
    'bot:play:' || v_caller, v_now, interval '1 minute', 5
  ) then
    raise exception 'Terlalu sering memanggil Amba Bot. Tunggu sebentar ya.'
      using errcode = 'PT429';
  end if;

  insert into public.messages (
    user_id,
    user_name,
    photo_url,
    text,
    file_url,
    file_name,
    file_type,
    reply_to
  )
  values (
    null,
    'Amba Bot',
    'https://cdn.zass.in/7FyG0dKE5D.jpg',
    left(coalesce(p_text, ''), 2000),
    nullif(btrim(coalesce(p_file_url, '')), ''),
    nullif(btrim(coalesce(p_file_name, '')), ''),
    nullif(btrim(coalesce(p_file_type, '')), ''),
    p_reply_to
  )
  returning id into v_msg_id;

  return v_msg_id;
end;
$$;

revoke all on function public.send_amba_bot_message(text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.send_amba_bot_message(text, text, text, text, jsonb)
  to authenticated;

commit;
