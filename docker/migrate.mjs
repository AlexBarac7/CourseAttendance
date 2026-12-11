import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const directory = new URL("../supabase/migrations/", import.meta.url);
const migrations = (await readdir(directory)).filter((file) => /^\d{14}_.+\.sql$/.test(file)).sort();
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

try {
  await db.query("select pg_advisory_lock(75142817)");
  await db.query("create schema if not exists supabase_migrations");
  await db.query(`
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key,
      statements text[],
      name text
    )
  `);
  const { rows } = await db.query("select version from supabase_migrations.schema_migrations");
  const applied = new Set(rows.map(({ version }) => version));
  for (const file of migrations) {
    const version = file.slice(0, 14);
    if (applied.has(version)) continue;
    const sql = await readFile(new URL(file, directory), "utf8");
    await db.query("begin");
    try {
      await db.query(sql);
      await db.query(
        "insert into supabase_migrations.schema_migrations (version, statements, name) values ($1, $2, $3)",
        [version, [sql], file.slice(15, -4)],
      );
      await db.query("commit");
      console.log(`Applied ${file}`);
    } catch (error) {
      await db.query("rollback");
      throw new Error(`Migration failed: ${file} (${error.code ?? "unknown error"})`);
    }
  }
} finally {
  await db.end();
}
