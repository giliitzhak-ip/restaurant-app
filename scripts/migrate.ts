import "./env";
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  // נעילה כדי ששתי הרצות במקביל לא יחילו אותה מיגרציה פעמיים
  await client.query("SELECT pg_advisory_lock(727001)");
  try {
    const dir = path.join(process.cwd(), "db", "migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const done = new Set(
      (await client.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
    );
    let applied = 0;
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(dir, f), "utf8");
      process.stdout.write(`→ ${f} ... `);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [f]);
        await client.query("COMMIT");
        console.log("OK");
        applied++;
      } catch (e) {
        await client.query("ROLLBACK");
        console.log("FAILED");
        throw e;
      }
    }
    console.log(applied ? `הוחלו ${applied} מיגרציות.` : "מסד הנתונים מעודכן.");
  } finally {
    await client.query("SELECT pg_advisory_unlock(727001)");
    await client.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
