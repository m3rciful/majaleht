#!/usr/bin/env node
// PreToolUse hook: blocks Claude from reading or touching secret env files
// (.env, .env.prod, .env.local, ...). Only .env.example is allowed.
// Exit code 2 = block the tool call; stderr is shown to Claude.
import { basename } from "node:path";

const input = JSON.parse(await readStdin());
const tool = input.tool_name;
const args = input.tool_input ?? {};

const isSecretFile = (p) => {
  const name = basename(String(p));
  return /^\.env(\..+)?$/.test(name) && name !== ".env.example";
};

// A ".env" path token in a shell command: start, space, slash, quote, = or <>
// before it (so `process.env.X` is not matched), not followed by ".example"
const secretInCommand = (cmd) =>
  /(^|[\s/"'=<>])\.env(?!\.example\b)(\.[\w-]+)?(?![\w.-])/.test(cmd);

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
      /(^|[/{,*])\.env/.test(fileGlob) && !/\.env\.example/.test(fileGlob);
  }
}

if (blocked) {
  process.stderr.write(
    "Blocked by .claude/hooks/guard-secrets.mjs: secret env files (.env, .env.prod, ...) " +
      "must not be read or changed. Use .env.example for variable names.\n",
  );
  process.exit(2);
}

async function readStdin() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data || "{}";
}
