import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import pg from "../runner/node_modules/pg";

// Disposable Linux PG16. Match delivery/exercise-fixture.ts's public prerequisites.
export async function database(root: string) {
  const bin = "/usr/lib/postgresql/16/bin";
  const dir = mkdtempSync("/tmp/maia-cap-");
  const run = (tool: string, ...args: string[]) =>
    execFileSync(join(bin, tool), args, {
      cwd: dir,
      env: { PATH: bin + ":/usr/bin:/bin", HOME: dir, LC_ALL: "C" },
      encoding: "utf8",
    });
  const db = new pg.Pool({
    host: dir,
    port: 54839,
    database: "postgres",
    user: "postgres",
    ssl: false,
    max: 72,
    connectionTimeoutMillis: 10000,
  });
  let stopped = false;
  async function close() {
    if (stopped) return;
    try {
      await db.end();
    } finally {
      if (existsSync(join(dir, "data/postmaster.pid")))
        run("pg_ctl", "-D", "data", "-w", "-m", "fast", "stop");
      rmSync(dir, { recursive: true, force: true });
      stopped = true;
    }
  }
  try {
    run(
      "initdb",
      "--no-locale",
      "-E",
      "UTF8",
      "-U",
      "postgres",
      "--auth-local=trust",
      "--auth-host=reject",
      "-D",
      "data",
    );
    run(
      "pg_ctl",
      "-D",
      "data",
      "-l",
      "log",
      "-w",
      "-o",
      `-k ${dir} -h '' -p 54839`,
      "start",
    );
    const {
      rows: [{ safe }],
    } = await db.query(
      "select inet_server_addr() is null and current_setting('listen_addresses')='' and current_setting('server_version_num')::int/10000=16 and current_setting('unix_socket_directories')=$1 as safe",
      [dir],
    );
    if (!safe) throw Error("Wrong disposable PostgreSQL cluster");
    const env = join(root, "runner", "db", "migrations", "env");
    const sql = (name: string) => readFileSync(join(env, name), "utf8");
    await db.query(`create table intent(id uuid primary key, pr_number serial, branch text);
    create unique index intent_pr_unique on intent(pr_number) where pr_number is not null;
    create table claim(intent_id uuid primary key,holder text,expires_at timestamptz);
    create table intent_need(intent_id uuid,need_id uuid,level text)`);
    await db.query(sql("20261209232522_forge_outbox.sql"));
    await db.query(
      "alter table forge_outbox add column adapter text, add column task text, add column parked_at timestamptz",
    );
    const files = readdirSync(env)
      .filter((f) => /^\d{14}_delivery(?:_\w+)?\.sql$/.test(f))
      .sort();
    if (files.length !== 14)
      throw Error("Unexpected delivery migration inventory");
    for (const name of files) await db.query(sql(name));
    return { db, close };
  } catch (err) {
    await close();
    throw err;
  }
}
