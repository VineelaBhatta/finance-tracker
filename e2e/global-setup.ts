import pg from 'pg'

/** Starts every run from an empty database: deleting users cascades to all of their data. */
export default async function globalSetup() {
  // Locally the credentials live in backend/.env; in CI they come from the job environment.
  try {
    process.loadEnvFile('../backend/.env')
  } catch {
    /* no .env file: rely on the environment */
  }
  const client = new pg.Client({
    host: process.env.POSTGRES_HOST ?? 'localhost',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.E2E_POSTGRES_DB ?? 'finance_tracker_e2e',
  })
  await client.connect()
  try {
    // The tables may not exist yet on the very first run (migrations run when the API starts).
    const { rows } = await client.query("select to_regclass('public.users') as t")
    if (rows[0].t) await client.query('delete from users')
  } finally {
    await client.end()
  }
}
