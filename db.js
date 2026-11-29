import pg from 'pg';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
export const q = async (text, params = []) => (await pool.query(text, params)).rows;
export const one = async (text, params) => (await q(text, params))[0];

const SCHEMA = [
`create table if not exists admin_users(id serial primary key, username text unique not null, name text not null,
  pass text not null, role text not null check(role in('SUPER_ADMIN','EXAM_ADMIN','EXAM_SUPERVISOR','VIEW_ONLY')),
  active boolean not null default true, created_at timestamptz not null default now())`,
`create table if not exists admin_sessions(token_hash text primary key, admin_id int not null references admin_users on delete cascade, expires_at timestamptz not null)`,
`create table if not exists classes(id serial primary key, name text unique not null)`,
`create table if not exists admin_classes(admin_id int references admin_users on delete cascade, class_id int references classes on delete cascade, primary key(admin_id,class_id))`,
`create table if not exists participants(id serial primary key, exam_no text unique not null, name text not null, class_id int not null references classes)`,
`create table if not exists exam_sessions(id serial primary key, name text not null, starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'draft' check(status in('draft','active','ended')), cbt_url text not null default '',
  seb_config_key text not null default '', integration_secret text not null, created_at timestamptz not null default now())`,
`create table if not exists session_participants(session_id int references exam_sessions on delete cascade, participant_id int references participants on delete cascade,
  status text not null default 'not_started', access text not null default 'UNKNOWN', app_status text not null default 'unknown',
  app_checked_at timestamptz, last_seen timestamptz, started_at timestamptz, finished_at timestamptz, primary key(session_id,participant_id))`,
`create table if not exists devices(id serial primary key, session_id int not null, participant_id int not null, token_hash text unique not null,
  user_agent text, os text, browser text, screen text, native boolean not null default false, nonce text, consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(), foreign key(session_id,participant_id) references session_participants on delete cascade)`,
`create table if not exists app_verifications(id serial primary key, session_id int not null, participant_id int not null, method text not null,
  result text not null, detail jsonb not null default '{}', checked_at timestamptz not null default now(),
  foreign key(session_id,participant_id) references session_participants on delete cascade)`,
`create table if not exists activity_events(id bigserial primary key, session_id int not null, participant_id int not null, device_id int references devices on delete set null,
  client_id text not null, type text not null, source text not null, confidence text not null, detail jsonb not null default '{}',
  client_at timestamptz, at timestamptz not null default now(), unique(session_id,participant_id,client_id),
  foreign key(session_id,participant_id) references session_participants on delete cascade)`,
`create index if not exists ev_idx on activity_events(session_id,participant_id,type)`,
`create or replace view screenshot_events as select * from activity_events where type='screenshot'`,
`create or replace view split_screen_events as select * from activity_events where type='split_screen'`,
`create table if not exists risk_alerts(id serial primary key, session_id int not null, participant_id int not null, rule text not null, level text not null,
  reason text not null, status text not null default 'open' check(status in('open','confirmed','dismissed')), note text not null default '',
  reviewed_by int references admin_users on delete set null, reviewed_at timestamptz, created_at timestamptz not null default now(),
  unique(session_id,participant_id,rule), foreign key(session_id,participant_id) references session_participants on delete cascade)`,
`create table if not exists audit_logs(id bigserial primary key, admin_id int, username text, action text not null, detail jsonb not null default '{}', ip text, at timestamptz not null default now())`
];
export async function migrate() { for (const s of SCHEMA) await q(s); }
