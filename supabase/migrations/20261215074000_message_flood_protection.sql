begin;

create schema if not exists ebd_private;
revoke all on schema ebd_private from public;

create table if not exists ebd_private.message_rate_windows (
  bucket text primary key,
  expires_at timestamptz not null,
  used integer not null
);

create index if not exists message_rate_windows_expires_idx
  on ebd_private.message_rate_windows (expires_at);

revoke all on ebd_private.message_rate_windows from public, anon, authenticated;
alter table ebd_private.message_rate_windows enable row level security;

create or replace function ebd_private.consume_message_rate(
  bucket_key text, request_time timestamptz, window_size interval, max_requests integer
)
returns boolean
language sql
set search_path = pg_catalog
as $$
  with consumed as (
    insert into ebd_private.message_rate_windows as rates (bucket, expires_at, used)
    values (bucket_key, request_time + window_size, 1)
    on conflict (bucket) do update
    set expires_at = case
          when rates.expires_at <= request_time then excluded.expires_at
          else rates.expires_at
        end,
        used = case when rates.expires_at <= request_time then 1 else rates.used + 1 end
    where rates.expires_at <= request_time or rates.used < max_requests
    returning 1
  )
  select exists (select 1 from consumed);
$$;

create or replace function ebd_private.guard_message_flood()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  sender uuid := auth.uid();
  request_time timestamptz := clock_timestamp();
  normalized_text text;
begin
  -- SQL Editor, system operations, and soft deletes do not consume chat quota.
  if sender is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.deleted is true or
       (old.deleted is not true and new.text is not distinct from old.text) then
      return new;
    end if;
  end if;

  if not exists (
    select 1 from auth.users
    where id = sender and (banned_until is null or banned_until <= request_time)
  ) then
    raise exception 'Akun ini tidak bisa mengirim pesan.' using errcode = '42501';
  end if;

  if not ebd_private.consume_message_rate(
    'sender:burst:' || sender, request_time, interval '10 seconds', 6
  ) or not ebd_private.consume_message_rate(
    'sender:minute:' || sender, request_time, interval '1 minute', 24
  ) then
    raise exception 'Kirimnya terlalu cepat. Tunggu sebentar, lalu coba lagi.'
      using errcode = 'PT429';
  end if;

  normalized_text := btrim(regexp_replace(lower(coalesce(new.text, '')), '[[:space:]]+', ' ', 'g'));
  if char_length(normalized_text) >= 16 and not ebd_private.consume_message_rate(
    'sender:text:' || sender || ':' || md5(normalized_text), request_time, interval '30 seconds', 2
  ) then
    raise exception 'Pesan yang sama baru saja dikirim beberapa kali.'
      using errcode = 'PT429';
  end if;

  if normalized_text ~ '(^|[^[:alnum:]_])([[:alnum:]-]+[.])+[[:alpha:]]{2,}([^[:alnum:]_]|$)'
    and not ebd_private.consume_message_rate(
      'room:link:' || md5(normalized_text), request_time, interval '1 minute', 3
    ) then
    raise exception 'Pesan dengan tautan yang sama baru saja dikirim beberapa kali.'
      using errcode = 'PT429';
  end if;

  -- Reclaim a small batch without waiting on other senders' active counters.
  delete from ebd_private.message_rate_windows as expired
  using (
    select bucket from ebd_private.message_rate_windows
    where expires_at <= request_time
    order by expires_at
    limit 12
    for update skip locked
  ) as stale
  where expired.bucket = stale.bucket;

  return new;
end;
$$;

revoke all on function ebd_private.consume_message_rate(text, timestamptz, interval, integer)
  from public, anon, authenticated;
revoke all on function ebd_private.guard_message_flood() from public, anon, authenticated;

drop trigger if exists guard_message_flood on public.messages;
create trigger guard_message_flood
before insert or update of text, deleted on public.messages
for each row execute function ebd_private.guard_message_flood();

commit;
