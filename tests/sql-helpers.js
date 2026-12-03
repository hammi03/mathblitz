// Local SQL tests: the database functions run in PGlite (Postgres compiled to WebAssembly,
// in-process, no network). A small stand-in for what Supabase provides around the public
// schema (auth.users, auth.uid(), the anon/authenticated roles and their default grants)
// is created first, then the SQL that is live, then the new migrations.
//
// What this proves: the SQL logic, the RLS policies and the grants as written.
// What it does not prove: Supabase's own auth, PostgREST, network or the live database's
// actual state. PGlite is PostgreSQL 19, the live database 17.
const fs   = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const ROOT = path.join(__dirname, '..');

// Applied to the live database in this order (history, kept as files in the repo root)
const LEGACY = ['supabase-schema.sql', 'supabase-phase3.sql', 'supabase-ranks.sql', 'supabase-security.sql'];
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

const SUPABASE_STUB = `
    create role anon          nologin;
    create role authenticated nologin;
    create role service_role  nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    -- Supabase grants the API roles everything on public tables and functions; RLS and
    -- explicit revokes are what actually protect the data.
    alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

    create schema auth;
    grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (
        id                 uuid primary key default gen_random_uuid(),
        email              text unique,
        raw_user_meta_data jsonb default '{}'::jsonb,
        created_at         timestamptz default now()
    );
    create table auth.identities (
        id      uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade
    );
    create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
    $$;
    grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
`;

function migrationFiles() {
    if (!fs.existsSync(MIGRATIONS_DIR)) return [];
    return fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql')).sort();
}

// A fresh database. { migrations: false } stops after the live (legacy) state.
async function freshDb({ migrations = true } = {}) {
    const db = new PGlite();
    await db.exec(SUPABASE_STUB);
    for (const f of LEGACY) await db.exec(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    if (migrations) {
        for (const f of migrationFiles()) await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'));
    }
    return wrap(db);
}

function wrap(db) {
    // Runs one statement as an API caller: uid = a user id (role authenticated) or null (anon).
    // Returns the rows; a database error rejects with its message.
    async function as(uid, sql, params = []) {
        return db.transaction(async tx => {
            await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
            await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
            return (await tx.query(sql, params)).rows;
        });
    }
    // Superuser access for setting up and inspecting state (like the Supabase dashboard)
    async function admin(sql, params = []) { return (await db.query(sql, params)).rows; }

    // A signed-up user: auth.users row, profile created by the trigger
    async function signUp(username, email = `${username}@example.test`) {
        const [u] = await admin(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
            [email, JSON.stringify({ username })]);
        await admin('insert into auth.identities (user_id) values ($1)', [u.id]);
        return u.id;
    }
    return { db, as, admin, signUp, close: () => db.close() };
}

// The error text of a rejected call, for assert.match
async function errorOf(promise) {
    try { await promise; } catch (e) { return e.message; }
    return null;
}

module.exports = { freshDb, errorOf, LEGACY, MIGRATIONS_DIR, migrationFiles };
