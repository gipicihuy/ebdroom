begin;

grant delete on public.messages to authenticated;

create policy "Owner can permanently delete messages"
  on public.messages for delete
  to authenticated
  using ((select auth.uid()) = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c'::uuid);

commit;
