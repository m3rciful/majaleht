#!/usr/bin/env node
// PreToolUse hook: blocks Claude from reading or touching secret env files
// (.env, .env.prod, .env.local, ...), the GitHub CLI login (~/.config/gh) and
// the Claude login (~/.claude/.credentials.json). Only .env.example is allowed.
// Exit code 2 = block the tool call; stderr is shown to Claude.
import { basename } from "node:path";

const input = JSON.parse(await readStdin());
const tool = input.tool_name;
const args = input.tool_input ?? {};

// GitHub CLI token lives in ~/.config/gh/hosts.yml
const GH_CONFIG = /\.config\/gh(\/|$)/;
// Claude login token; ~/.claude is the host folder shared by all dev
// containers, so this one token is valid for every project
const CLAUDE_CREDENTIALS = /\.credentials\.json\b/;

const isSecretFile = (p) => {
  const name = basename(String(p));
  if (GH_CONFIG.test(String(p))) return true;
  if (CLAUDE_CREDENTIALS.test(name)) return true;
  return /^\.env(\..+)?$/.test(name) && name !== ".env.example";
};

// A ".env" path token in a shell command: start, space, slash, quote, = or <>
// before it (so `process.env.X` is not matched), not followed by ".example"
const secretInCommand = (cmd) =>
  /(^|[\s/"'=<>])\.env(?!\.example\b)(\.[\w-]+)?(?![\w.-])/.test(cmd) ||
  GH_CONFIG.test(cmd) ||
  CLAUDE_CREDENTIALS.test(cmd) ||
  /\bgh\s+auth\s+token\b/.test(cmd);

let blocked = false;
if (tool === "Bash") {
  blocked = secretInCommand(String(args.command ?? ""));
} else {
  const paths = [args.file_path, args.path, args.notebook_path].filter(Boolean);
  blocked = paths.some(isSecretFile);
  // Grep/Glob over a directory could still match .env files
  if (!blocked && (tool === "Grep" || tool === "Glob")) {
    // Grep's `pattern` is file content (e.g. "process.env"), only its glob counts
    const fileGlob = String((tool === "Grep" ? args.glob : args.pattern) ?? "");
    blocked =
      (/(^|[/{,*])\.env/.test(fileGlob) && !/\.env\.example/.test(fileGlob)) ||
      /(^|[/{,*])\.credentials/.test(fileGlob);
  }
}

if (blocked) {
  process.stderr.write(
    "Blocked by .claude/hooks/guard-secrets.mjs: secret env files (.env, .env.prod, ...) " +
      "the GitHub CLI login (~/.config/gh) and the Claude login (~/.claude/.credentials.json) " +
      "must not be read or changed. Use .env.example for variable names.\n",
  );
  process.exit(2);
}

async function readStdin() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data || "{}";
}
