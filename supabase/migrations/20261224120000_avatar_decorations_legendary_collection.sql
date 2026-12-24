-- Expand the cosmetic catalogue without modifying existing preferences or policies.
begin;
alter table public.avatar_decorations
  drop constraint avatar_decorations_frame_check,
  add constraint avatar_decorations_frame_check
    check (frame_id in ('none', 'orbit', 'sakura', 'ember', 'aurora', 'luna', 'blackhole', 'dragon', 'cyber', 'seraph', 'reaper', 'tide'));
commit;
