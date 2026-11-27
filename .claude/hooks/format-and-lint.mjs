#!/usr/bin/env node
// PostToolUse hook (Edit/Write): formats the changed file with Prettier and
// runs ESLint --fix on it. Remaining ESLint problems are reported back to
// Claude (exit code 2) so they are fixed right away, not at `npm run check`.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { relative, isAbsolute } from "node:path";

const input = JSON.parse(await readStdin());
const file = input.tool_input?.file_path;
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

if (!file || !existsSync(file)) process.exit(0);
const rel = relative(root, file);
// Only files inside the project, not ignored build or dependency folders
if (
  rel.startsWith("..") ||
  isAbsolute(rel) ||
  /^(node_modules|\.next)\//.test(rel)
) {
  process.exit(0);
}

const bin = (name) => `${root}/node_modules/.bin/${name}`;
const run = (cmd, args) =>
  execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: "pipe" });

if (/\.(m?[jt]sx?|css|json|md|ya?ml)$/.test(rel)) {
  try {
    run(bin("prettier"), ["--write", "--ignore-unknown", rel]);
  } catch {
    // Syntax errors are reported by ESLint/TypeScript; do not block here
  }
}

if (/\.m?[jt]sx?$/.test(rel)) {
  try {
    run(bin("eslint"), ["--fix", "--no-warn-ignored", rel]);
  } catch (err) {
    process.stderr.write(
      `ESLint problems in ${rel}:\n${err.stdout ?? err.message}`,
    );
    process.exit(2);
  }
}

async function readStdin() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data || "{}";
}
