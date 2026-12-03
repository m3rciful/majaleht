// Running pg_dump, pg_restore and tar for backups.
import { spawn, type ChildProcess } from "node:child_process";

/**
 * Connection settings for the PostgreSQL tools as environment variables:
 * the password stays out of the process list.
 */
export function pgEnv(url: string): NodeJS.ProcessEnv {
  const u = new URL(url);
  const sslmode = u.searchParams.get("sslmode");
  return {
    ...process.env,
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    ...(sslmode ? { PGSSLMODE: sslmode } : {}),
  };
}

/** Resolves when the process exits with 0; rejects with its stderr. */
export function finished(child: ChildProcess, name: string): Promise<void> {
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-4000);
  });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${name} failed (${code}): ${stderr.trim()}`)),
    );
  });
}

export function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const child = spawn(command, args, {
    env,
    stdio: ["ignore", "ignore", "pipe"],
  });
  return finished(child, command);
}
