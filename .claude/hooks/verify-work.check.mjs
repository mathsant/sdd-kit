// Run with: node --test .claude/hooks/verify-work.check.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { onSubagentStop } from "./verify-work.mjs";

const hook = fileURLToPath(new URL("./verify-work.mjs", import.meta.url));
let id = 0;
function project(checks) {
  const dir = mkdtempSync(path.join(tmpdir(), "verify-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  mkdirSync(path.join(dir, ".claude"));
  if (checks) writeFileSync(path.join(dir, ".claude", "verify.json"), JSON.stringify({ checks }));
  writeFileSync(path.join(dir, "a.ts"), "x");
  return dir;
}
const stop = (cwd, extra = {}) => onSubagentStop({ cwd, agent_id: `t${process.pid}-${id++}`, agent_type: "backend", last_assistant_message: "STATUS: concluído", ...extra });
const ok = { name: "ok", command: "node -e \"process.exit(0)\"" };
const bad = { name: "types", command: "node -e \"console.log('TS2322 here'); process.exit(1)\"" };

test("passes without config, without checks and with green checks", () => {
  assert.equal(stop(project()), null);
  assert.equal(stop(project([])), null);
  assert.equal(stop(project([ok])), null);
});

test("sends the agent back with the real output", () => {
  const result = stop(project([ok, bad]));
  assert.equal(result.decision, "block");
  assert.match(result.reason, /TS2322 here/);
});

test("an honest partial or blocked report is accepted", () => {
  for (const status of ["STATUS: parcial", "**STATUS:** bloqueado"]) assert.equal(stop(project([bad]), { last_assistant_message: status }), null);
});

test("quoting the hook message does not skip the checks", () => {
  const dir = project([bad]);
  for (const report of ['O hook pediu "STATUS: parcial" em caso de falha.\nSTATUS: concluído', 'STATUS: concluído\nO hook disse: entregue com "STATUS: parcial".', "STATUS: parcial\nCorrigido.\nSTATUS: concluído"])
    assert.equal(stop(dir, { last_assistant_message: report })?.decision, "block", report);
});

test("checks can be limited to some agents and run from a subdirectory", () => {
  assert.equal(stop(project([{ ...bad, agents: ["frontend"] }])), null);
  const dir = project([bad]);
  mkdirSync(path.join(dir, "src"));
  assert.equal(stop(path.join(dir, "src")).decision, "block");
});

test("still checks when the folder is not a git repository", () => {
  const dir = project([bad]);
  rmSync(path.join(dir, ".git"), { recursive: true });
  assert.equal(stop(dir).decision, "block");
});

test("skips when git confirms nothing changed", () => {
  const dir = project([bad]);
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"], { cwd: dir });
  assert.equal(stop(dir), null);
});

test("gives up after three blocks", () => {
  const dir = project([bad]);
  const agent_id = `loop-${process.pid}`;
  const results = [1, 2, 3, 4].map(() => stop(dir, { agent_id })?.decision ?? "pass");
  assert.deepEqual(results, ["block", "block", "block", "pass"]);
});

test("works as a process and by hand", () => {
  const dir = project([bad]);
  const asHook = spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: dir, agent_id: `p-${process.pid}`, agent_type: "backend" }), encoding: "utf8" });
  assert.equal(JSON.parse(asHook.stdout).decision, "block");
  assert.equal(spawnSync(process.execPath, [hook, "--run"], { cwd: dir }).status, 1);
  assert.equal(spawnSync(process.execPath, [hook, "--run"], { cwd: project([ok]) }).status, 0);
});
