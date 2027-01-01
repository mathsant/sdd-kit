#!/usr/bin/env node
// PreToolUse guard for the agent team (.claude/agents/).
//
// 1. Defense agents are read-only: no edits, and Bash limited to an allowlist.
// 2. The tech lead and the product manager only write planning/docs files, never code.
// 3. No agent edits the guard rails (agents, hooks, skills, commands, rules, settings), and
//    specialists do not edit the specs they are measured against.
// 4. Specialists do not commit or rewrite the working tree: only the tech lead does.
// 5. No agent ships to production. Outside an agent, the same action asks for confirmation.
//
// This is a safety net against mistakes, not a sandbox: a script written by a builder
// can still do anything your shell can. Keep production credentials and branch
// protection as the real barrier.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const READ_ONLY = new Set(["appsec", "code-reviewer", "sre", "support", "performance"]);
// Agents that plan instead of building: each one writes only to its own paths.
const PLANNERS = {
  "tech-lead": { writable: ["specs/", "docs/", "design/", ".specify/memory/", "CLAUDE.md"], hint: "Delegue ao dono: dba, backend, frontend, mobile, devops, qa ou tech-writer." },
  "product-manager": { writable: ["product/"], readOnlyBash: true, hint: "Escreva só em product/ e entregue o resto como recomendação ao tech-lead ou ao humano." },
};
// Everyone else who builds. They share the working tree, so git history is not theirs to touch.
const SPECIALISTS = new Set(["dba", "backend", "frontend", "mobile", "devops", "qa", "tech-writer"]);
const PROTECTED_PATHS = [
  ".claude/agents/", ".claude/hooks/", ".claude/skills/", ".claude/commands/", ".claude/rules/",
  ".claude/settings.json", ".claude/settings.local.json", ".claude/verify.json",
];
const SPEC_PATHS = ["specs/", ".specify/"];
const PROTECTED_BRANCHES = /^(main|master|production|prod|release([/-].*)?)$/;
const WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

// ---------- shell parsing ----------

// Splits a command line into segments of tokens, honoring quotes. Nested commands
// ($(...), backticks) are returned in `nested`; `redirects` lists output targets.
export function parseShell(source) {
  const heredocs = [];
  const text = source.replace(/\\\r?\n/g, " ").replace(
    /<<-?\s*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n([\s\S]*?)\n[ \t]*\2(?=\s|\)|$)/g,
    (_, _q, _tag, rest, body) => (heredocs.push(body), ` <<HEREDOC ${rest}\n`),
  );
  const segments = [];
  const nested = [];
  const redirects = [];
  let tokens = [];
  let token = null;
  const endToken = () => {
    if (token !== null) tokens.push(token);
    token = null;
  };
  const endSegment = () => {
    endToken();
    if (tokens.length) segments.push(tokens);
    tokens = [];
  };
  const readNested = (start) => {
    let depth = 1;
    let i = start;
    for (; i < text.length && depth; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")") depth--;
    }
    nested.push(text.slice(start, i - 1));
    return i - 1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      const stop = end < 0 ? text.length : end;
      token = (token ?? "") + text.slice(i + 1, stop);
      i = stop;
    } else if (c === '"') {
      token ??= "";
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === "\\") token += text[++i] ?? "";
        else if (text[i] === "$" && text[i + 1] === "(") i = readNested(i + 2);
        else if (text[i] === "`") {
          const end = text.indexOf("`", i + 1);
          nested.push(text.slice(i + 1, end < 0 ? undefined : end));
          i = end < 0 ? text.length : end;
        } else token += text[i];
      }
    } else if (c === "\\") {
      token = (token ?? "") + (text[++i] ?? "");
    } else if ((c === "$" || c === "<" || c === ">") && text[i + 1] === "(") {
      token = (token ?? "") + "$()";
      i = readNested(i + 2);
    } else if (c === "`") {
      const end = text.indexOf("`", i + 1);
      nested.push(text.slice(i + 1, end < 0 ? undefined : end));
      token = (token ?? "") + "$()";
      i = end < 0 ? text.length : end;
    } else if (c === "#" && token === null) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i++;
    } else if (c === ">") {
      if (token !== null && /^\d+$/.test(token)) token = null;
      endToken();
      if (text[i + 1] === ">" || text[i + 1] === "|") i++;
      const target = /^\s*(&?[^\s;|&<>()]*)/.exec(text.slice(i + 1));
      redirects.push(target[1]);
      i += target[0].length;
    } else if (/[;|&\n(){}]/.test(c)) {
      // `&>` redirects both streams
      if (c === "&" && text[i + 1] === ">") continue;
      if ((c === "{" || c === "}") && token !== null) token += c;
      else endSegment();
    } else if (/\s/.test(c)) endToken();
    else token = (token ?? "") + c;
  }
  endSegment();
  return { segments, nested, redirects, heredocs };
}

const baseName = (command) => command.replace(/\\/g, "/").split("/").pop().replace(/\.(exe|cmd|bat|ps1)$/i, "").toLowerCase();
const SHELL_KEYWORDS = new Set(["if", "then", "else", "elif", "while", "until", "do", "!", "time", "exec", "command", "nohup", "builtin"]);

// Removes env assignments, wrappers and package runners: `CI=1 sudo npx vercel` -> `vercel`.
function unwrap(tokens) {
  let t = [...tokens];
  const dropFlags = () => {
    while (t[0]?.startsWith("-")) t.shift();
  };
  for (;;) {
    while (t[0] !== undefined && (/^[A-Za-z_]\w*=/.test(t[0]) || SHELL_KEYWORDS.has(t[0]))) t.shift();
    if (!t.length) return t;
    const name = baseName(t[0]);
    if (["sudo", "env", "xargs", "npx", "bunx", "pnpx", "nice"].includes(name)) {
      t.shift();
      dropFlags();
    } else if (name === "timeout") {
      t.shift();
      dropFlags();
      t.shift();
    } else if (["pnpm", "yarn", "npm", "bun"].includes(name) && ["dlx", "exec", "x"].includes(t[1])) {
      t = t.slice(2);
      dropFlags();
    } else return [name.replace(/@.*$/, "") || name, ...t.slice(1)];
  }
}

// Every simple command in the line, including those inside $(...), `sh -c` and `eval`.
function allCommands(source, depth = 0) {
  if (depth > 5) return [];
  const { segments, nested, heredocs } = parseShell(source);
  const found = [];
  for (const segment of segments) {
    const t = unwrap(segment);
    if (!t.length) continue;
    found.push(t);
    const isShell = ["bash", "sh", "zsh", "dash", "pwsh", "powershell"].includes(t[0]);
    if (isShell) {
      const at = t.findIndex((a, i) => i > 0 && /^-\w*c\w*$/i.test(a));
      if (at > 0 && t[at + 1]) found.push(...allCommands(t[at + 1], depth + 1));
      if (segment.includes("<<HEREDOC")) heredocs.forEach((h) => found.push(...allCommands(h, depth + 1)));
    }
    if (t[0] === "eval") found.push(...allCommands(t.slice(1).join(" "), depth + 1));
  }
  for (const inner of nested) found.push(...allCommands(inner, depth + 1));
  return found;
}

// ---------- read-only allowlist ----------

const any = () => true;
const without = (...patterns) => (args) => !args.some((a) => patterns.some((p) => p.test(a)));
const firstIn = (...allowed) => (args) => allowed.includes(args.find((a) => !a.startsWith("-")));
const subcommand = (table) => (args) => {
  const at = args.findIndex((a) => !a.startsWith("-"));
  const check = table[args[at]];
  return Boolean(check) && check(args.slice(at + 1), args);
};
const noOutputFile = without(/^-o/, /^-r/, /^-a$/, /^--(output|report|fix|autofix|json-output|sarif-output)/, /^fix$/);

function gitReadOnly(args) {
  let rest = [...args];
  for (;;) {
    if (rest[0] === "-C") rest = rest.slice(2);
    else if (rest[0] === "--no-pager") rest = rest.slice(1);
    else break;
  }
  const [sub, ...params] = rest;
  const safeParams = without(/^--output/, /^--ext-diff/, /^-O/, /^--open-files-in-pager/);
  const listOnly = (extra = []) => params.every((p) => ["-a", "-r", "-v", "-vv", "-l", "--list", "--all", ...extra].includes(p));
  const plain = ["diff", "log", "show", "status", "blame", "rev-parse", "rev-list", "ls-files", "ls-tree", "grep", "shortlog", "describe", "merge-base", "cat-file"];
  if (plain.includes(sub)) return safeParams(params);
  if (sub === "branch") return listOnly(["--show-current", "--merged", "--no-merged"]);
  if (sub === "tag") return listOnly();
  if (sub === "remote") return listOnly() || params[0] === "get-url";
  if (sub === "stash") return params[0] === "list" || params[0] === "show";
  return false;
}

const packageManager = subcommand({
  audit: without(/^fix$/, /^--fix/),
  ls: any, list: any, outdated: any, why: any, explain: any, view: any,
});

// Add project-specific read-only commands here.
const READ_ONLY_COMMANDS = {
  ...Object.fromEntries(
    ["cd", "pwd", "ls", "cat", "head", "tail", "wc", "grep", "egrep", "fgrep", "cut", "tr", "nl", "diff", "comm", "cmp", "stat", "du", "df",
      "echo", "printf", "jq", "basename", "dirname", "realpath", "readlink", "which", "test", "[", "true", "false"].map((c) => [c, any]),
  ),
  rg: without(/^--pre/, /^--hostname-bin/),
  // Only `sed -n 10,40p file`: any other script could write files or run commands.
  sed: (args) => args[0] === "-n" && /^\d+(,(\d+|\$))?p$/.test(args[1] ?? "") && !args.slice(2).some((a) => a.startsWith("-")),
  sort: without(/^-\w*o/, /^--o/, /^--compress-program/),
  tree: without(/^-\w*o/, /^--output/),
  file: without(/^-\w*C/, /^--compile/),
  find: without(/^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/),
  git: gitReadOnly,
  npm: packageManager, pnpm: packageManager, yarn: packageManager,
  gh: (args) => {
    const table = { pr: ["view", "diff", "checks", "list"], issue: ["view", "list"], run: ["view", "list"], release: ["view", "list"] };
    return Boolean(table[args[0]]?.includes(args[1]));
  },
  docker: (args) => ["ps", "logs", "inspect", "stats", "images"].includes(args[0]) || (args[0] === "compose" && firstIn("ps", "logs")(args.slice(1))),
  semgrep: noOutputFile, gitleaks: noOutputFile, trivy: noOutputFile, "osv-scanner": noOutputFile, govulncheck: noOutputFile,
};

export function readOnlyViolation(source) {
  const { segments, nested, redirects } = parseShell(source);
  if (nested.length) return "substituição de comando ($(...), crase)";
  if (/<</.test(source)) return "heredoc";
  const badRedirect = redirects.find((r) => !/^(&\d|\/dev\/null)$/.test(r));
  if (badRedirect !== undefined) return `redirecionamento para arquivo (${badRedirect})`;
  for (const [command, ...args] of segments) {
    // The command must be bare: no path, env prefix or wrapper that could change what runs.
    if (!Object.hasOwn(READ_ONLY_COMMANDS, command)) return `\`${command}\` não está na lista de comandos de leitura`;
    if (!READ_ONLY_COMMANDS[command](args)) return `\`${[command, ...args].join(" ").slice(0, 80)}\` pode alterar algo`;
  }
  return null;
}

// ---------- files written by shell commands ----------

// Commands that write or remove the files named in their arguments. Best effort: a script
// can always write something this does not see.
const last = (files) => files.slice(-1);
const FILE_WRITERS = {
  rm: (f) => f, rmdir: (f) => f, unlink: (f) => f, touch: (f) => f, truncate: (f) => f, tee: (f) => f, mv: (f) => f,
  cp: last, ln: last, install: last, rsync: last,
  chmod: (f) => f.slice(1), chown: (f) => f.slice(1),
  dd: (_, args) => args.filter((a) => a.startsWith("of=")).map((a) => a.slice(3)),
  sed: (f, args) => {
    if (!args.some((a) => /^(-[a-zA-Z]*i|--in-place)/.test(a))) return [];
    return args.some((a) => /^(-e|-f|--expression|--file)/.test(a)) ? f : f.slice(1);
  },
};

// Absolute paths a command line writes to, including inside $(...) and `bash -c`.
function shellWrites(source, cwd, depth = 0) {
  if (depth > 5) return [];
  const { segments, nested, redirects } = parseShell(source);
  const targets = redirects.filter((t) => t && !t.startsWith("&") && !t.startsWith("/dev/")).map((t) => path.resolve(cwd, t));
  let dir = cwd;
  for (const segment of segments) {
    const [command, ...args] = unwrap(segment);
    if (command === "cd" && args[0]) {
      dir = path.resolve(dir, args[0]);
      // Redirects are not tied to a segment, so also read them from the new directory.
      targets.push(...redirects.filter((t) => t && !/^(&|\/dev\/)/.test(t)).map((t) => path.resolve(dir, t)));
    } else if (command && Object.hasOwn(FILE_WRITERS, command)) {
      const files = args.filter((a) => !a.startsWith("-"));
      targets.push(...FILE_WRITERS[command](files, args).map((t) => path.resolve(dir, t)));
    } else if (command === "git" && ["rm", "mv"].includes(args[0])) {
      targets.push(...args.slice(1).filter((a) => !a.startsWith("-")).map((t) => path.resolve(dir, t)));
    } else if (["bash", "sh", "zsh", "dash"].includes(command)) {
      const at = args.findIndex((a) => /^-\w*c\w*$/.test(a));
      if (at >= 0 && args[at + 1]) targets.push(...shellWrites(args[at + 1], dir, depth + 1));
    } else if (command === "eval") targets.push(...shellWrites(args.join(" "), dir, depth + 1));
  }
  for (const inner of nested) targets.push(...shellWrites(inner, dir, depth + 1));
  return targets;
}

// Path relative to the checkout. An agent isolated in .claude/worktrees/<name>/ works on a
// copy of the repository, so the same rules apply from that root.
function repoRelative(projectDir, target) {
  const relative = path.relative(projectDir, target).replace(/\\/g, "/");
  return relative.replace(/^\.claude\/worktrees\/[^/]+(\/|$)/, "");
}

const isWithin = (relative, list) =>
  list.some((p) => (p.endsWith("/") ? `${relative}/`.toLowerCase().startsWith(p.toLowerCase()) : relative.toLowerCase() === p.toLowerCase()));

// True when the target is inside one of the paths, is a parent of one, or is a glob matching one.
function touches(relative, list) {
  if (isWithin(relative, list)) return true;
  if (relative === "") return true;
  const glob = relative
    .split("/")
    .map((part) => (/^[*?]/.test(part) ? "(?!\\.)" : "") + part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]"))
    .join("/");
  const pattern = new RegExp(`^${glob}(/|$)`, "i");
  return list.some((p) => pattern.test(p.replace(/\/$/, "")));
}

// ---------- git for agents ----------

const gitCommands = (source) => allCommands(source).filter((t) => t[0] === "git").map((t) => t.slice(1));

function gitSubcommand(args) {
  let rest = [...args];
  while (rest[0]?.startsWith("-")) rest = rest.slice(rest[0] === "-C" || rest[0] === "-c" ? 2 : 1);
  return rest;
}

// Specialists may look at git and stage files; everything else can lose a teammate's work.
function specialistGitViolation(source) {
  for (const args of gitCommands(source)) {
    const rest = gitSubcommand(args);
    if (["add", "mv", "rm", "fetch", "clone", "apply", "check-ignore", "ls-remote", "--version"].includes(rest[0]) || !rest.length) continue;
    if (!gitReadOnly(rest)) return `git ${rest.join(" ")}`.slice(0, 80);
  }
  return null;
}

// The tech lead commits and merges, but does not throw away uncommitted work.
function discardsWork(source) {
  for (const args of gitCommands(source)) {
    const [sub, ...params] = gitSubcommand(args);
    const discards =
      (sub === "reset" && params.some((p) => ["--hard", "--merge", "--keep"].includes(p))) ||
      (sub === "clean" && params.some((p) => /^(-[a-zA-Z]*f|--force)/.test(p))) ||
      (sub === "checkout" && params.some((p) => ["--", ".", "-f", "--force"].includes(p))) ||
      (sub === "restore" && !(params.includes("--staged") && !params.includes("--worktree"))) ||
      (sub === "stash" && ["drop", "clear"].includes(params[0]));
    if (discards) return `git ${[sub, ...params].join(" ")}`.slice(0, 80);
  }
  return null;
}

// ---------- production gate ----------

function git(cwd, ...args) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }).trim();
  } catch {
    return "";
  }
}

function isProtectedBranch(name, cwd) {
  const branch = name.replace(/^\+/, "").replace(/^refs\/heads\//, "");
  const defaultBranch = git(cwd, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, "");
  return PROTECTED_BRANCHES.test(branch) || (defaultBranch !== "" && branch === defaultBranch);
}

function pushReachesProduction(args, cwd, switchedTo) {
  if (args.some((a) => /^(--force|--force-with-lease.*|--mirror|--all|--branches|--tags|--follow-tags|--delete|-[a-z]*[fd][a-z]*)$/.test(a))) return true;
  const positional = args.filter((a) => !a.startsWith("-"));
  const current = switchedTo ?? git(cwd, "branch", "--show-current");
  const refs = positional.slice(1);
  if (!refs.length) {
    const upstream = git(cwd, "rev-parse", "--abbrev-ref", "@{push}").replace(/^[^/]+\//, "");
    return isProtectedBranch(current, cwd) || (upstream !== "" && isProtectedBranch(upstream, cwd));
  }
  return refs.some((ref) => {
    if (ref === "tag" || ref.startsWith("+") || ref.startsWith(":") || ref.includes("refs/tags/")) return true;
    const target = ref.includes(":") ? ref.split(":").pop() : ref;
    if (git(cwd, "tag", "--list", target)) return true;
    return isProtectedBranch(target === "HEAD" ? current : target, cwd);
  });
}

const PRODUCTION_COMMANDS = [
  /^gh (pr merge|release (create|edit|upload)|workflow run|deployment)\b/,
  /^gh api\b.*(\/merges?\b|\/dispatches\b|\/releases\b|\/deployments\b)/,
  /^vercel( deploy)?( .*)? --prod\b/, /^vercel (promote|rollback|alias)\b/,
  /^netlify deploy .*(--prod|-p)\b/,
  /^(fly|flyctl) (deploy|launch|releases|secrets|scale)\b/, /^railway (up|redeploy|deploy)\b/, /^render .*(deploy|restart)/,
  /^wrangler( pages| versions)? (deploy|publish)\b/, /^firebase deploy\b/, /^heroku\b.*(promote|releases|container:release|config:set)/,
  /^(serverless|sls|sam|cdk|copilot|amplify|eb) .*(deploy|publish|push|destroy|remove)\b/,
  /^(eas|eas-cli) (submit|update|deploy)\b/, /^(eas|eas-cli) build\b.*--auto-submit/, /^fastlane\b/, /^shorebird (release|patch)\b/,
  /^(npm|pnpm|yarn|bun)( npm)? publish\b/, /^(docker|podman)( image| buildx build\b.*)? (push|--push)\b/,
  /^kubectl .*\b(apply|create|delete|patch|replace|edit|scale|set|rollout|exec|drain)\b/, /^helm (install|upgrade|uninstall|rollback)\b/,
  /^(terraform|tofu|terragrunt) .*\b(apply|destroy|import)\b/, /^pulumi (up|destroy)\b/, /^ansible-playbook\b/,
  /^aws (?!.*\b(help|describe-[\w-]+|list-[\w-]+|get-[\w-]+|ls|filter-log-events|tail)\b)/, /^gcloud .*\bdeploy\b/, /^az .*\b(deploy|deployment|up)\b/,
  /^prisma (migrate deploy|db push)\b/, /^supabase (db push|functions deploy)\b/,
  // Package/Make scripts whose name says they ship something.
  /^(npm|pnpm|yarn|bun|make|just|task)( run| run-script)? [\w:.-]*\b(deploy|release|publish|ship)\b/,
];

export function productionViolation(source, cwd) {
  let dir = cwd;
  let switchedTo; // branch checked out earlier in the same command line
  for (const tokens of allCommands(source)) {
    if (tokens[0] === "cd" && tokens[1]) {
      dir = path.resolve(dir, tokens[1]);
      continue;
    }
    if (tokens[0] === "git") {
      let args = tokens.slice(1);
      let gitDir = dir;
      while (args[0]?.startsWith("-")) {
        if (args[0] === "-C") gitDir = path.resolve(gitDir, args[1] ?? ".");
        args = args.slice(args[0] === "-C" || args[0] === "-c" ? 2 : 1);
      }
      if (args[0] === "checkout" || args[0] === "switch") switchedTo = args.slice(1).find((a) => !a.startsWith("-")) ?? switchedTo;
      if (args[0] === "push" && pushReachesProduction(args.slice(1), gitDir, switchedTo)) return tokens.join(" ");
      continue;
    }
    const line = tokens.join(" ");
    if (PRODUCTION_COMMANDS.some((p) => p.test(line))) return line;
  }
  return null;
}

// Tools from connectors (Render, GitHub, Vercel...).
function isProductionMcpTool(tool) {
  if (!tool.startsWith("mcp__")) return false;
  const action = tool.split("__").pop().toLowerCase();
  if (/^(get|list|read|search|describe|query)[_-]/.test(action)) return false;
  return /deploy|publish|promote|rollback|release|merge_pull|create_(web|static|cron|postgres|key)|update_environment|suspend|resume_service/.test(action);
}

// ---------- decision ----------

const GUARD_RAILS = "Agentes não editam as próprias regras (.claude/: agents, hooks, skills, commands, rules, settings e verify.json). Proponha a mudança ao humano.";
const SPECS = "Especialistas não alteram specs/ nem .specify/. Se a spec, o plano ou o contrato precisa mudar, pare e peça ao tech-lead no relatório.";

export function decide(input, projectDir) {
  const { tool_name: tool, tool_input: params = {}, agent_type: agent } = input;
  const cwd = input.cwd || projectDir;
  const deny = (reason) => ({ decision: "deny", reason });

  if (READ_ONLY.has(agent)) {
    const role = `O agente ${agent} é da defesa: analisa e não altera nada.`;
    if (WRITE_TOOLS.has(tool)) return deny(`${role} Devolva o achado no relatório, com o dono sugerido.`);
    if (tool === "PowerShell") return deny(`${role} Use Bash com comandos de leitura.`);
    if (tool.startsWith("mcp__")) return deny(`${role} Ferramentas de conectores não são liberadas para a defesa.`);
    if (tool === "Bash") {
      const violation = readOnlyViolation(params.command ?? "");
      if (violation) return deny(`${role} Bloqueado: ${violation}. Use Read/Grep/Glob ou um comando de leitura simples; se precisar executar algo, peça no relatório para o qa rodar.`);
    }
    return null;
  }

  const planner = agent && Object.hasOwn(PLANNERS, agent) ? PLANNERS[agent] : null;
  const isShell = tool === "Bash" || tool === "PowerShell";
  if (agent && WRITE_TOOLS.has(tool)) {
    const relative = repoRelative(projectDir, path.resolve(cwd, params.file_path ?? params.notebook_path ?? ""));
    if (isWithin(relative, PROTECTED_PATHS)) return deny(GUARD_RAILS);
    if (SPECIALISTS.has(agent) && isWithin(relative, SPEC_PATHS)) return deny(SPECS);
    if (planner && !isWithin(relative, planner.writable)) return deny(`O ${agent} não altera ${relative}. ${planner.hint}`);
  }

  if (agent && isShell && !planner?.readOnlyBash) {
    const command = params.command ?? "";
    for (const target of shellWrites(command, cwd)) {
      const relative = repoRelative(projectDir, target);
      if (relative.startsWith("..") || path.isAbsolute(relative)) continue; // outside the project, e.g. /tmp
      if (touches(relative, PROTECTED_PATHS)) return deny(GUARD_RAILS);
      if (SPECIALISTS.has(agent) && touches(relative, SPEC_PATHS)) return deny(SPECS);
      if (planner && !isWithin(relative, planner.writable)) return deny(`O ${agent} não altera ${relative}. ${planner.hint}`);
    }
    if (SPECIALISTS.has(agent)) {
      const violation = specialistGitViolation(command);
      if (violation) return deny(`Só o tech-lead mexe no histórico e na árvore de trabalho. Bloqueado: ${violation}. Deixe os arquivos alterados no lugar e informe no relatório.`);
    }
    if (agent === "tech-lead") {
      const violation = discardsWork(command);
      if (violation) return deny(`Isto descarta trabalho não commitado dos agentes. Bloqueado: ${violation}. Devolva ao dono ou peça ao humano.`);
    }
  }

  if (planner?.readOnlyBash && (tool === "Bash" || tool === "PowerShell")) {
    const violation = tool === "PowerShell" ? "PowerShell" : readOnlyViolation(params.command ?? "");
    if (violation) return deny(`O ${agent} só roda comandos de leitura. Bloqueado: ${violation}. Para gravar em product/, use Write ou Edit.`);
  }

  const shipping =
    tool === "Bash" || tool === "PowerShell" ? productionViolation(params.command ?? "", cwd) : isProductionMcpTool(tool) ? tool : null;
  if (shipping) {
    const what = shipping.slice(0, 120);
    return agent
      ? deny(`Só o humano libera para produção. Bloqueado: ${what}. Não tente outro caminho: registre o comando no release.md e peça para o humano executar.`)
      : { decision: "ask", reason: `Isto pode chegar em produção: ${what}. Confirma?` };
  }
  return null;
}

function main() {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const result = decide(input, process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
  if (!result) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: result.decision, permissionDecisionReason: result.reason },
    }),
  );
}

if (process.argv[1] && path.basename(process.argv[1]) === "team-guard.mjs") main();
