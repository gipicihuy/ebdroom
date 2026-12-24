alter table public.avatar_decorations
  drop constraint avatar_decorations_frame_check,
  add constraint avatar_decorations_frame_check
    check (frame_id in ('none', 'orbit', 'sakura', 'ember', 'aurora', 'luna', 'blackhole', 'dragon', 'cyber', 'seraph', 'reaper', 'tide', 'gilded', 'glacier', 'volt', 'venom', 'king', 'ambatron'));
