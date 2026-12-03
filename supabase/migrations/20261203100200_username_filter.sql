-- QuantQuiz 1.0 · WP3.5 · B-22 (App Store guideline 1.2: user-generated content)
-- Usernames are shown on leaderboards. Offensive or official-looking names are refused:
--   * sign-up with such a name gets the neutral player_xxxxxxxx instead (as for a taken name),
--   * username_available() answers false for them.
-- The lists are kept identical with js/usernames.js (tests/usernames.test.js).
-- Reporting a name: in-app link to the contact address; renaming is done by the owner
-- (docs/RELEASE_CHECKLIST.md, moderation). Existing names are not changed here.
-- Safe to run more than once.

create or replace function _username_blocked(p_username text)
returns boolean
language sql immutable set search_path = public as $$
    with n as (
        -- lower case, no underscores, digits read as letters (n1gg → nigg)
        select translate(replace(lower(p_username), '_', ''), '013457', 'oieast') as s
    )
    select exists (
        select 1 from n, unnest(array[
            'fuck', 'shit', 'cunt', 'bitch', 'nigg', 'faggot', 'retard', 'whore', 'slut', 'porn',
            'penis', 'vagina', 'pussy', 'wank', 'twat', 'bastard', 'hitler', 'nazi', 'siegheil',
            'fotze', 'hurensohn', 'wichser', 'schlampe', 'missgeburt', 'arschloch', 'spast'
        ]) as w
        where position(w in n.s) > 0
    ) or exists (
        select 1 from n, unnest(array[
            'admin', 'moderator', 'official', 'support', 'quantquiz', 'mathblitz'
        ]) as w
        where left(n.s, length(w)) = w
    );
$$;

revoke execute on function _username_blocked(text) from public, anon, authenticated;

create or replace function handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
    wanted text := new.raw_user_meta_data->>'username';
    v_name text;
begin
    if wanted ~ '^[A-Za-z0-9_]{3,20}$'
       and not _username_blocked(wanted)
       and not exists (select 1 from profiles where lower(username) = lower(wanted)) then
        v_name := wanted;
    else
        v_name := 'player_' || substr(replace(new.id::text, '-', ''), 1, 8);
    end if;
    insert into profiles (id, username) values (new.id, v_name);
    return new;
end;
$$;

revoke execute on function handle_new_user() from public, anon, authenticated;

create or replace function username_available(p_username text)
returns boolean
language sql stable security definer set search_path = public as $$
    select not _username_blocked(p_username)
       and not exists (select 1 from profiles where lower(username) = lower(p_username));
$$;

notify pgrst, 'reload schema';
