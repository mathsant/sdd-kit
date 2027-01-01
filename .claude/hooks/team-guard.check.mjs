// Run with: node --test .claude/hooks/team-guard.check.mjs
// (named .check so the project test runner does not pick it up)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decide } from "./team-guard.mjs";

const repo = mkdtempSync(path.join(tmpdir(), "guard-"));
const git = (...args) => execFileSync("git", args, { cwd: repo, stdio: "ignore" });
git("init", "-b", "main");
git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "--allow-empty", "-m", "init");
git("tag", "v1.0.0");
git("checkout", "-b", "feat/login");

const bash = (agent_type, command) => decide({ tool_name: "Bash", tool_input: { command }, agent_type, cwd: repo }, repo)?.decision ?? "pass";
const write = (agent_type, file) => decide({ tool_name: "Write", tool_input: { file_path: path.join(repo, file) }, agent_type, cwd: repo }, repo)?.decision ?? "pass";

test("defense can run read-only commands", () => {
  for (const command of [
    "git diff main...HEAD", "git --no-pager log --oneline -10 | head -5", "git diff 2>/dev/null", "ls -la src 2>&1", "cat package.json | jq '.dependencies'",
    "grep -rnE 'eval\\(|exec\\(' src || true", "rg -n 'a > b; rm x' src", "npm audit --json", "find . -name '*.ts' -not -path './node_modules/*'",
    "git branch --show-current", "cd src && git status", "gh pr diff 12", "docker compose logs api", "semgrep --config auto src",
    "sed -n 1,80p src/a.ts", "sed -n '5,$p' src/a.ts",
  ]) assert.equal(bash("appsec", command), "pass", command);
});

test("defense cannot change anything", () => {
  for (const command of [
    "rm -rf src", "echo x > src/a.ts", "echo x >> a", "sed -i s/a/b/ x", "git checkout .", "git commit -m x", "git stash", "npm install", "npm audit fix",
    "npm audit --fix", "find . -delete", "find . -exec rm {} +", "cat a | tee b", "echo $(rm x)", "echo \"`rm x`\"", "ls; touch x", "ls\ntouch x", "ls & touch x",
    "node -e 'x'", "bash -c 'touch x'", "FOO=1 ls", "/tmp/ls", "sort a -o b", "git diff --output=x", "git grep -O sh x", "git branch new", "git -c a.b=c status",
    "cat <<EOF\nx\nEOF", "ls &> out", "diff <(touch x) a", "semgrep --autofix src", "xargs rm", "constructor", "ls 2>x",
    "sed -n '1w out' a", "sed -n 1p -i a", "sed -n '1e touch x' a",
  ]) for (const agent of ["appsec", "code-reviewer", "sre", "support", "performance"]) assert.equal(bash(agent, command), "deny", command);
  assert.equal(write("performance", "src/a.ts"), "deny");
  assert.equal(decide({ tool_name: "mcp__db__run", agent_type: "sre" }, repo).decision, "deny");
});

test("tech lead writes planning files only", () => {
  for (const file of ["specs/001-login/tasks.md", "docs/a.md", "CLAUDE.md", ".specify/memory/architecture.md"]) assert.equal(write("tech-lead", file), "pass", file);
  for (const file of ["src/a.ts", "package.json", "specs/../src/a.ts", "../outside.md", ".specify/scripts/bash/common.sh"]) assert.equal(write("tech-lead", file), "deny", file);
  for (const command of ["echo x > src/a.ts", "sed -i s/a/b/ src/a.ts", "cd src && echo x > a.ts", "cp /tmp/a src/a.ts", "rm -rf src", "bash -c 'touch src/a.ts'"]) assert.equal(bash("tech-lead", command), "deny", command);
  for (const command of ["sed -i 's/- \\[ \\]/- [x]/' specs/001-login/tasks.md", "echo x >> specs/001-login/review.md", "npm test > /tmp/out.log 2>&1", "npm test 2>&1 | tail -20"]) assert.equal(bash("tech-lead", command), "pass", command);
});

test("tech lead commits and merges but does not discard work", () => {
  for (const command of ["git add -A && git commit -m x", "git merge --no-ff worktree-agent-1", "git -C .claude/worktrees/agent-1 commit -am x", "git worktree remove .claude/worktrees/agent-1", "git restore --staged a"]) assert.equal(bash("tech-lead", command), "pass", command);
  for (const command of ["git reset --hard", "git checkout .", "git checkout -- src", "git restore src", "git clean -fd", "git stash drop"]) assert.equal(bash("tech-lead", command), "deny", command);
});

test("product manager writes to product/ only and reads the rest", () => {
  for (const file of ["product/backlog.md", "product/ideas/quotes.md"]) assert.equal(write("product-manager", file), "pass", file);
  for (const file of ["src/a.ts", "specs/001-login/spec.md", "product/../src/a.ts", "products/a.md", ".claude/settings.json"]) assert.equal(write("product-manager", file), "deny", file);
  for (const command of ["git log --oneline -20", "ls specs"]) assert.equal(bash("product-manager", command), "pass", command);
  for (const command of ["touch x", "echo x > product/a.md", "npm publish"]) assert.equal(bash("product-manager", command), "deny", command);
});

test("builders write code but not the guard rails", () => {
  assert.equal(write("backend", "src/a.ts"), "pass");
  for (const file of [".claude/agents/appsec.md", ".claude/hooks/team-guard.mjs", ".claude/settings.json", ".claude/skills/team-protocol/SKILL.md", ".claude/commands/team.md", ".claude/verify.json"]) assert.equal(write("backend", file), "deny", file);
  for (const command of ["echo x > .claude/hooks/team-guard.mjs", "rm -rf .claude/hooks", "rm -rf .claude", "rm -rf .claude/h*", "cd .claude && rm -rf hooks", "cd .claude && echo x > settings.json", "sed -i s/a/b/ .claude/settings.json", "cp x .claude/verify.json", "mv .claude/hooks /tmp/h", "git rm -r .claude/hooks", "rm -rf ."]) {
    for (const agent of ["backend", "tech-lead", "general-purpose"]) assert.equal(bash(agent, command), "deny", `${agent}: ${command}`);
  }
  for (const command of ["rm *.log", "rm -rf dist/*", "echo x > src/a.ts", "cat .claude/settings.json", "touch src/claude.ts"]) assert.equal(bash("backend", command), "pass", command);
});

test("specialists do not edit the specs", () => {
  for (const agent of ["backend", "qa", "devops", "tech-writer"]) {
    for (const file of ["specs/001-login/spec.md", "specs/001-login/contracts/api.yaml", ".specify/memory/constitution.md"]) assert.equal(write(agent, file), "deny", file);
    assert.equal(bash(agent, "echo x >> specs/001-login/tasks.md"), "deny");
  }
  assert.equal(write("qa", "src/login.spec.ts"), "pass");
});

test("specialists do not touch git history or the working tree", () => {
  for (const command of ["git commit -m x", "git push -u origin feat/login", "git reset --hard", "git checkout .", "git restore src", "git stash", "git stash pop", "git clean -fd", "git checkout -b x", "git merge x", "git rebase main", "git -C . commit -m x", "bash -c 'git stash'"]) {
    for (const agent of ["dba", "backend", "frontend", "mobile", "devops", "qa", "tech-writer"]) assert.equal(bash(agent, command), "deny", `${agent}: ${command}`);
  }
  for (const command of ["git status", "git diff", "git log --oneline -5", "git add src", "git mv src/a.ts src/b.ts", "git stash list"]) assert.equal(bash("backend", command), "pass", command);
});

test("the same rules apply inside an isolated worktree", () => {
  const wt = ".claude/worktrees/agent-1";
  assert.equal(write("frontend", `${wt}/src/a.ts`), "pass");
  for (const file of [`${wt}/.claude/hooks/team-guard.mjs`, `${wt}/specs/001-login/spec.md`]) assert.equal(write("frontend", file), "deny", file);
  const inside = (command) => decide({ tool_name: "Bash", tool_input: { command }, agent_type: "frontend", cwd: path.join(repo, wt) }, repo)?.decision ?? "pass";
  assert.equal(inside("echo x > src/a.ts"), "pass");
  assert.equal(inside("rm -rf .claude/hooks"), "deny");
});

const shipping = [
  "git push origin main", "git push origin HEAD:main", "git push origin +feat/login", "git push --force", "git push -f origin feat/login", "git push origin v1.0.0",
  "git push --tags", "git checkout main && git push origin main", "git checkout main && git push", "git switch main; git merge feat/login; git push", "gh pr merge 3 --squash", "npx vercel --prod", "CI=1 npx -y vercel@latest deploy --prod",
  "npm publish", "npm run deploy", "pnpm deploy:prod", "make release", "kubectl apply -f k8s", "kubectl -n prod rollout restart deploy/api", "terraform apply -auto-approve",
  "terraform -chdir=infra apply", "aws ecs update-service --cluster x", "aws s3 sync . s3://b", "bash -c 'vercel --prod'", "echo $(fly deploy)", "eas submit -p ios",
  "docker push x/y", "npx prisma migrate deploy", "if true; then fly deploy; fi", "bash <<EOF\nfly deploy\nEOF",
];
test("no agent ships to production", () => {
  for (const command of shipping) for (const agent of ["devops", "tech-lead", "backend", "general-purpose"]) assert.equal(bash(agent, command), "deny", command);
  assert.equal(decide({ tool_name: "mcp__Render__trigger_deploy", agent_type: "devops" }, repo).decision, "deny");
});

test("outside an agent, shipping asks for confirmation", () => {
  for (const command of shipping) assert.equal(bash(undefined, command), "ask", command);
});

test("everyday work is not blocked", () => {
  for (const command of [
    "git push", "git checkout -b feat/other && git push -u origin feat/other", "git push -u origin feat/login", "npm test", "npm run build", "docker compose up -d", "docker build -t x .", "vercel dev", "terraform plan",
    "aws logs tail /x", "npx prisma migrate dev", "git commit -m \"docs: explain npm publish and kubectl apply\"", "flutter test", "helm template .",
    "git commit -m \"$(cat <<'EOF'\nchore: document vercel deploy\n\nnpm publish is manual; fly deploy too\nEOF\n)\"", "git log --grep 'npm publish'",
  ]) for (const agent of ["tech-lead", "general-purpose", undefined]) assert.equal(bash(agent, command), "pass", command);
  for (const command of ["npm test", "npm run build", "docker build -t x .", "terraform plan", "npx prisma migrate dev", "npm run lint > /dev/null 2>&1"]) assert.equal(bash("devops", command), "pass", command);
  assert.equal(decide({ tool_name: "mcp__Render__list_deploys", agent_type: "devops" }, repo), null);
});

test("runs as a hook process", () => {
  const hook = fileURLToPath(new URL("./team-guard.mjs", import.meta.url));
  const input = JSON.stringify({ tool_name: "Bash", tool_input: { command: "touch x" }, agent_type: "sre", cwd: repo });
  const run = spawnSync(process.execPath, [hook], { input, encoding: "utf8" });
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision, "deny");
  assert.notEqual(spawnSync(process.execPath, [hook], { input: "not json" }).status, 0);
});
