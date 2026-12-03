-- QuantQuiz · Live security probes against the real Supabase database (Sprint 3, 2026-12-03)
--
-- Run in the Supabase SQL editor (or via MCP execute_sql) as the project owner.
-- NOTHING PERSISTS: the block ends with RAISE EXCEPTION on purpose, so Postgres rolls back
-- everything it did (test accounts, rounds, the deletion, today's daily set if it created
-- it). The result is the JSON in the error message "QQ_LIVE_RESULT {...}".
-- No email is sent: mails come from Supabase Auth, not from the database.
--
-- Expected (result of 2026-12-03, all as expected):
--   T00 3 · T01 player_xxxxxxxx · T10 permission denied for table game_sessions
--   T11 new row violates row-level security policy · T12 0 rows
--   T13/T14 permission denied for function · T15 20 questions for <today>
--   T16 Admin_Team=f qq_live_b=f fresh_name_qq=t · T20/T21/T22 0 rows
--   T23 ok:true · T24 invalid_session · T25 finished_too_early · T26 session_expired
--   T27 invalid_session · T28 same as guest set: true · T29 daily_already_played
--   T31 done · T32 all 0 · T33 profile=1 daily=1 username=qq_live_b
-- Check afterwards that the counts are unchanged and no 'qq-live-%' user exists.

do $$
declare
  r   jsonb := '{}';
  a   uuid := gen_random_uuid();
  b   uuid := gen_random_uuid();
  c   uuid := gen_random_uuid();
  res jsonb; s uuid; s2 uuid; qs jsonb; ans int[]; n int; txt text;
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
    ('00000000-0000-0000-0000-000000000000', a, 'authenticated', 'authenticated', 'qq-live-a@example.test', '{"username":"qq_live_a"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', b, 'authenticated', 'authenticated', 'qq-live-b@example.test', '{"username":"qq_live_b"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', c, 'authenticated', 'authenticated', 'qq-live-c@example.test', '{"username":"Admin_Team"}', now(), now());
  r := r || jsonb_build_object('T00 profiles created by trigger', (select count(*) from profiles where id in (a, b, c)));
  r := r || jsonb_build_object('T01 sign-up as Admin_Team gets', (select username from profiles where id = c));

  -- ── guest (anon) ──
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  begin execute 'set local role anon'; perform count(*) from game_sessions; txt := 'ALLOWED'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T10 anon reads game_sessions', txt);
  begin execute 'set local role anon'; insert into profiles (id, username) values (gen_random_uuid(), 'intruder'); txt := 'ALLOWED'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T11 anon inserts a profile', txt);
  begin execute 'set local role anon'; update profiles set total_xp = 999999; get diagnostics n = row_count; txt := n || ' rows'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T12 anon sets everyone''s XP', txt);
  begin execute 'set local role anon'; perform start_game('classic', 'easy', 60); txt := 'ALLOWED'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T13 anon starts a ranked game', txt);
  begin execute 'set local role anon'; perform delete_account(); txt := 'ALLOWED'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T14 anon calls delete_account', txt);
  begin execute 'set local role anon'; res := get_daily_questions()::jsonb; txt := jsonb_array_length(res->'questions') || ' questions for ' || (res->>'date'); execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T15 anon gets today''s daily', txt);
  begin execute 'set local role anon';
        txt := format('Admin_Team=%s qq_live_b=%s fresh_name_qq=%s', username_available('Admin_Team'), username_available('qq_live_b'), username_available('fresh_name_qq'));
        execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T16 username_available', txt);

  -- ── player A (authenticated) ──
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; update profiles set total_xp = 999999 where id = a; get diagnostics n = row_count; txt := n || ' rows'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T20 A raises own XP directly', txt);
  begin execute 'set local role authenticated'; update profiles set username = 'hijacked' where id = b; get diagnostics n = row_count; txt := n || ' rows'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T21 A renames B', txt);
  begin execute 'set local role authenticated'; delete from scores; get diagnostics n = row_count; txt := n || ' rows'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T22 A deletes all scores', txt);

  -- an honest classic round: 20 correct answers in 61 s
  execute 'set local role authenticated'; res := start_game('classic', 'easy', 60)::jsonb; execute 'reset role';
  s := (res->>'session_id')::uuid; qs := res->'questions';
  update game_sessions set started_at = now() - interval '61 seconds' where id = s;
  ans := array(select (q->>'a')::int * (q->>'b')::int from jsonb_array_elements(qs) with ordinality t(q, i) where i <= 20 order by i);
  begin execute 'set local role authenticated'; txt := submit_game(s, ans)::text; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T23 A honest round', txt);
  begin execute 'set local role authenticated'; txt := submit_game(s, ans)::text; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T24 A submits the same session again', txt);

  -- too fast: 20 correct answers in 5 s
  execute 'set local role authenticated'; res := start_game('classic', 'easy', 60)::jsonb; execute 'reset role';
  s := (res->>'session_id')::uuid; qs := res->'questions';
  update game_sessions set started_at = now() - interval '5 seconds' where id = s;
  ans := array(select (q->>'a')::int * (q->>'b')::int from jsonb_array_elements(qs) with ordinality t(q, i) where i <= 20 order by i);
  begin execute 'set local role authenticated'; txt := submit_game(s, ans)::text; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T25 A 20 correct in 5 s', txt);

  -- too late: a 60 s round submitted after 200 s
  execute 'set local role authenticated'; res := start_game('classic', 'easy', 60)::jsonb; execute 'reset role';
  s := (res->>'session_id')::uuid; qs := res->'questions';
  update game_sessions set started_at = now() - interval '200 seconds' where id = s;
  ans := array(select (q->>'a')::int * (q->>'b')::int from jsonb_array_elements(qs) with ordinality t(q, i) where i <= 20 order by i);
  begin execute 'set local role authenticated'; txt := submit_game(s, ans)::text; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T26 A 60 s round after 200 s', txt);

  -- B submits A's session
  execute 'set local role authenticated'; res := start_game('classic', 'easy', 60)::jsonb; execute 'reset role';
  s2 := (res->>'session_id')::uuid;
  update game_sessions set started_at = now() - interval '61 seconds' where id = s2;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; txt := submit_game(s2, ans)::text; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T27 B submits A''s session', txt);

  -- daily: B gets the guest set, one attempt only
  begin execute 'set local role authenticated';
        res := start_daily()::jsonb;
        txt := 'same as guest set: ' || ((res->'questions') = (get_daily_questions()::jsonb->'questions'));
        execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T28 B starts the daily', txt);
  begin execute 'set local role authenticated'; perform start_daily(); txt := 'ALLOWED'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T29 B starts the daily again', txt);

  -- A deletes their account
  r := r || jsonb_build_object('T30 A before delete', (select format('users=%s profiles=%s scores=%s sessions=%s',
      (select count(*) from auth.users where id = a), (select count(*) from profiles where id = a),
      (select count(*) from scores where user_id = a), (select count(*) from game_sessions where user_id = a))));
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; perform delete_account(); txt := 'done'; execute 'reset role';
  exception when others then txt := sqlerrm; end;
  r := r || jsonb_build_object('T31 A delete_account', txt);
  r := r || jsonb_build_object('T32 A after delete', (select format('users=%s identities=%s profiles=%s scores=%s dailies=%s sessions=%s',
      (select count(*) from auth.users where id = a), (select count(*) from auth.identities where user_id = a),
      (select count(*) from profiles where id = a), (select count(*) from scores where user_id = a),
      (select count(*) from daily_scores where user_id = a), (select count(*) from game_sessions where user_id = a))));
  r := r || jsonb_build_object('T33 B after A''s delete', (select format('profile=%s daily=%s username=%s',
      (select count(*) from profiles where id = b), (select count(*) from daily_scores where user_id = b),
      (select username from profiles where id = b))));

  raise exception 'QQ_LIVE_RESULT %', r::text;
end $$;
