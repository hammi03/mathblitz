-- QuantQuiz 1.0 · WP3.1/WP2.4 · owner decision E6
-- Guests and signed-in players play the same daily. Guests read today's 20 problems
-- here; signed-in players still start their one scored attempt with start_daily(),
-- which hands out the same set from daily_challenges.
-- Known trade-off (docs/ARCHITECTURE.md, competition integrity): the set can be seen
-- before a scored attempt starts. submit_game's plausibility limits still apply.
-- Safe to run more than once.

create or replace function get_daily_questions()
returns json
language plpgsql security definer set search_path = public as $$
declare
    today date := (now() at time zone 'utc')::date;
    qs    jsonb;
begin
    if not exists (select 1 from daily_challenges where date = today) then
        insert into daily_challenges (date, questions)
        values (today, _gen_questions('mixed', 20))
        on conflict (date) do nothing;
    end if;
    select questions into qs from daily_challenges where date = today;
    return json_build_object('date', today, 'questions', qs);
end;
$$;

revoke execute on function get_daily_questions() from public;
grant  execute on function get_daily_questions() to anon, authenticated;

notify pgrst, 'reload schema';
