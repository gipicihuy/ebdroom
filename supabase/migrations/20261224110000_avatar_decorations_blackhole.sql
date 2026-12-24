-- Extend the existing cosmetic allowlist. Existing frames and RLS remain unchanged.
begin;
alter table public.avatar_decorations
  drop constraint avatar_decorations_frame_check,
  add constraint avatar_decorations_frame_check
    check (frame_id in ('none', 'orbit', 'sakura', 'ember', 'aurora', 'luna', 'blackhole'));
commit;
