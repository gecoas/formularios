import { Pool, QueryResultRow } from 'pg';

const globalForDb = globalThis as unknown as { pool?: Pool; schemaReady?: Promise<void> };

export const pool = globalForDb.pool || new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://formularios:formularios@localhost:5432/formularios',
});
globalForDb.pool = pool;

const schema = `
CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  password_hash TEXT,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS admins (
  email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  school_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'superadmin')),
  created_at BIGINT NOT NULL,
  created_by TEXT,
  PRIMARY KEY (email, school_id)
);
CREATE TABLE IF NOT EXISTS forms (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS responses (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  school_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS school_settings (
  school_id TEXT PRIMARY KEY,
  courses JSONB NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS share_links (
  token TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  created_by TEXT NOT NULL,
  revoked_at BIGINT
);
CREATE INDEX IF NOT EXISTS share_links_form_idx ON share_links(form_id);
CREATE INDEX IF NOT EXISTS responses_form_created_idx ON responses(form_id, created_at DESC);
CREATE INDEX IF NOT EXISTS forms_school_created_idx ON forms(school_id, created_at DESC);
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_email_fkey;
`;

export async function ensureSchema() {
  if (!globalForDb.schemaReady) {
    globalForDb.schemaReady = pool.query(schema).then(() => undefined);
  }
  await globalForDb.schemaReady;
}

export async function query<T extends QueryResultRow = any>(text: string, values: unknown[] = []) {
  await ensureSchema();
  return pool.query<T>(text, values);
}
