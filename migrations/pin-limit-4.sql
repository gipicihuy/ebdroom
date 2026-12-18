alter table public.messages drop constraint if exists messages_pin_slot_check;
alter table public.messages add constraint messages_pin_slot_check check (
  ((pinned_at is null or deleted is true) and pin_slot is null) or
  (pinned_at is not null and deleted is not true and pin_slot is not null and pin_slot between 1 and 4)
);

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
      from generate_series(1, 4) as candidate
      where not exists (select 1 from public.messages where pin_slot = candidate)
      order by candidate limit 1;

      if new.pin_slot is null then
        raise exception 'Maksimal empat pesan tersemat.' using errcode = 'P0001';
      end if;
      new.pinned_at := clock_timestamp();
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;
