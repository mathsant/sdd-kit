#!/usr/bin/env node
// Runs the project's fast checks (lint, types) from .claude/verify.json.
//
// As a SubagentStop hook: a builder that reports "concluído" cannot finish while a check
// fails. Reporting "parcial" or "bloqueado" is always accepted, so an agent that is stuck
// says so instead of looping.
// By hand: node .claude/hooks/verify-work.mjs --run   (exit code 1 when a check fails)
//
// verify.json is filled in by /architecture. With no checks it does nothing. Keep the full
// test suite out of it: tests written before the implementation are supposed to fail.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const MAX_BLOCKS = 3;
const OUTPUT_LINES = 40;

export function loadChecks(root) {
  const file = path.join(root, ".claude", "verify.json");
  if (!existsSync(file)) return { checks: [], timeoutSeconds: 180 };
  const config = JSON.parse(readFileSync(file, "utf8"));
  return { checks: config.checks ?? [], timeoutSeconds: config.timeoutSeconds ?? 180 };
}

// Returns the failures; `agent` limits the run to the checks meant for that agent.
export function runChecks(root, agent) {
  const { checks, timeoutSeconds } = loadChecks(root);
  const selected = checks.filter((c) => !agent || !c.agents?.length || c.agents.includes(agent));
  const failures = [];
  for (const { name, command, directory = "." } of selected) {
    const run = spawnSync(command, { cwd: path.join(root, directory), shell: true, encoding: "utf8", timeout: timeoutSeconds * 1000, maxBuffer: 32 * 1024 * 1024 });
    if (run.status === 0) continue;
    const output = run.error ? String(run.error.message) : `${run.stdout}${run.stderr}`;
    failures.push({ name: name ?? command, command, output: output.trim().split("\n").slice(-OUTPUT_LINES).join("\n") });
  }
  return { ran: selected.length, failures };
}

const git = (cwd, ...args) => {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null; // not a repository, or git is missing
  }
};

// How many times this agent was already sent back.
function countBlock(agentId) {
  const dir = path.join(tmpdir(), "sdd-kit-verify");
  const file = path.join(dir, String(agentId).replace(/[^\w-]/g, "_"));
  const count = existsSync(file) ? Number(readFileSync(file, "utf8")) || 0 : 0;
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, String(count + 1));
  return count;
}

// Only a line that starts with STATUS counts, and the last one wins: a report may quote the
// hook message, which mentions "STATUS: parcial" in the middle of a sentence.
const reportedStatus = (report) => [...(report ?? "").matchAll(/^[ \t*#_`-]*STATUS[*_`]*:[ \t*_`]*(\S+)/gim)].at(-1)?.[1] ?? "";

export function onSubagentStop(input) {
  if (/^(parcial|bloqueado)/i.test(reportedStatus(input.last_assistant_message))) return null;
  const root = git(input.cwd, "rev-parse", "--show-toplevel") || process.env.CLAUDE_PROJECT_DIR || input.cwd;
  // Skip only when git confirms nothing changed. Without git there is no way to know, so check.
  if (git(root, "status", "--porcelain") === "") return null;
  const { failures } = runChecks(root, input.agent_type);
  if (!failures.length || countBlock(input.agent_id) >= MAX_BLOCKS) return null;
  const details = failures.map((f) => `## ${f.name}: \`${f.command}\`\n${f.output}`).join("\n\n");
  return {
    decision: "block",
    reason: `A verificação do projeto falhou. Corrija o que for da sua tarefa e entregue de novo. Se a falha não for sua ou você não conseguir resolver, entregue com "STATUS: parcial" e o erro real.\n\n${details}`,
  };
}

if (process.argv[1] && path.basename(process.argv[1]) === "verify-work.mjs") {
  if (process.argv.includes("--run")) {
    const root = git(process.cwd(), "rev-parse", "--show-toplevel") || process.cwd();
    const { ran, failures } = runChecks(root);
    for (const f of failures) console.log(`FALHOU ${f.name}: ${f.command}\n${f.output}\n`);
    console.log(ran ? `${ran - failures.length}/${ran} verificações passaram.` : "Nenhuma verificação em .claude/verify.json. Rode /architecture para preencher.");
    process.exitCode = failures.length ? 1 : 0;
  } else {
    const result = onSubagentStop(JSON.parse(readFileSync(0, "utf8")));
    if (result) process.stdout.write(JSON.stringify(result));
  }
}
