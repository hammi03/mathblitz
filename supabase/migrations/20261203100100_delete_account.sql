-- QuantQuiz 1.0 · WP3.3 · B-10 (App Store 5.1.1(v), Google Play account deletion)
-- A signed-in player deletes their own account from the app. Deleting the auth user
-- cascades: profiles → scores, daily_scores, game_sessions. Community problems they
-- submitted stay without a link to the account (on delete set null).
-- There is no parameter: the function can only ever delete the caller (auth.uid()).
-- Safe to run more than once.

create or replace function delete_account()
returns void
language plpgsql security definer set search_path = public as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then raise exception 'not_authenticated'; end if;
    delete from auth.users where id = uid;
end;
$$;

revoke execute on function delete_account() from public, anon;
grant  execute on function delete_account() to authenticated;

notify pgrst, 'reload schema';
