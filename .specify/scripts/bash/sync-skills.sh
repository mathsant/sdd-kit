#!/usr/bin/env bash
# Baixa (ou atualiza) as skills de terceiros que o kit traz copiadas em .claude/skills/.
# Cada skill vem do repositório oficial do autor; o LICENSE do repositório de origem
# é copiado junto, e o commit usado fica registrado em .claude/skills/VENDORED.lock.
#
# As skills distribuídas como plugin (superpowers, pm-skills, council, frontend-design,
# stripe) NÃO passam por aqui: elas são declaradas em .claude/settings.json
# e o próprio Claude Code instala e atualiza.
#
# Uso: sync-skills.sh            # baixa/atualiza todas
#      sync-skills.sh grill-me   # só as skills cujo nome for passado

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
SKILLS_DIR="$REPO_ROOT/.claude/skills"
LOCK_FILE="$SKILLS_DIR/VENDORED.lock"

# nome-local | repositório | caminho no repositório | arquivo de licença no repositório
SKILLS=(
    "grill-me|mattpocock/skills|skills/productivity/grill-me|LICENSE"
    "grilling|mattpocock/skills|skills/productivity/grilling|LICENSE"
    "grill-with-docs|mattpocock/skills|skills/engineering/grill-with-docs|LICENSE"
    "domain-modeling|mattpocock/skills|skills/engineering/domain-modeling|LICENSE"
    "idea-validator|dersi3/idea-validator-skill|skills/idea-validator|LICENSE"
    "vercel-react-best-practices|vercel-labs/agent-skills|skills/react-best-practices|"
    # Skills do time de agentes (.claude/agents/)
    # (sentry-security-review é renomeada para não colidir com o /security-review nativo do Claude Code)
    "sentry-security-review|getsentry/skills|skills/security-review|LICENSE"
    "slo-implementation|wshobson/agents|plugins/observability-monitoring/skills/slo-implementation|LICENSE"
    "debugging-strategies|wshobson/agents|plugins/developer-essentials/skills/debugging-strategies|LICENSE"
    "sql-optimization-patterns|wshobson/agents|plugins/developer-essentials/skills/sql-optimization-patterns|LICENSE"
    "github-actions-templates|wshobson/agents|plugins/cicd-automation/skills/github-actions-templates|LICENSE"
    "javascript-testing-patterns|wshobson/agents|plugins/javascript-typescript/skills/javascript-testing-patterns|LICENSE"
    "e2e-testing-patterns|wshobson/agents|plugins/developer-essentials/skills/e2e-testing-patterns|LICENSE"
    "changelog-automation|wshobson/agents|plugins/documentation-generation/skills/changelog-automation|LICENSE"
    "postgresql-table-design|wshobson/agents|plugins/database-design/skills/postgresql-table-design|LICENSE"
    "database-migration|wshobson/agents|plugins/framework-migration/skills/database-migration|LICENSE"
    "nodejs-backend-patterns|wshobson/agents|plugins/javascript-typescript/skills/nodejs-backend-patterns|LICENSE"
    "api-design-principles|wshobson/agents|plugins/backend-development/skills/api-design-principles|LICENSE"
    "react-native-architecture|wshobson/agents|plugins/frontend-mobile-development/skills/react-native-architecture|LICENSE"
    "flutter-apply-architecture-best-practices|flutter/skills|skills/flutter-apply-architecture-best-practices|LICENSE"
    "flutter-add-widget-test|flutter/skills|skills/flutter-add-widget-test|LICENSE"
)

# Arquivos do upstream que só repetem o resto da skill e custariam contexto se lidos.
PRUNE=(
    # ~108 KB: as mesmas regras de rules/ coladas em um arquivo só (o autor já mudou o nome uma vez)
    "vercel-react-best-practices/AGENTS.md"
    "vercel-react-best-practices/REFERENCE.md"
)
# Ajustes do kit sobre o upstream: .specify/patches/skills/<nome>.patch, aplicados depois da cópia.
PATCHES_DIR="$REPO_ROOT/.specify/patches/skills"

command -v git >/dev/null || { echo "ERRO: git não encontrado." >&2; exit 1; }

WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT
mkdir -p "$SKILLS_DIR"
NEW_LOCK="$WORK_DIR/lock"
: > "$NEW_LOCK"

for entry in "${SKILLS[@]}"; do
    IFS='|' read -r name repo path license <<< "$entry"
    if [[ $# -gt 0 ]] && [[ " $* " != *" $name "* ]]; then
        continue
    fi

    clone="$WORK_DIR/${repo//\//__}"
    if [[ ! -d "$clone" ]]; then
        echo "Clonando $repo..."
        git clone --quiet --depth 1 "https://github.com/$repo.git" "$clone"
    fi

    if [[ ! -d "$clone/$path" ]]; then
        echo "ERRO: $path não existe em $repo (a skill pode ter mudado de lugar)." >&2
        exit 1
    fi

    dest="$SKILLS_DIR/$name"
    rm -rf "$dest"
    cp -R "$clone/$path" "$dest"
    # O nome no frontmatter acompanha o nome local (só muda quando a skill é renomeada).
    if ! grep -q "^name: *$name *$" "$dest/SKILL.md"; then
        sed "1,/^name:/s/^name:.*/name: $name/" "$dest/SKILL.md" > "$WORK_DIR/skill.md"
        cp "$WORK_DIR/skill.md" "$dest/SKILL.md"
    fi
    if [[ -n "$license" && -f "$clone/$license" ]]; then
        cp "$clone/$license" "$dest/LICENSE.upstream"
    fi

    for file in "${PRUNE[@]}"; do
        if [[ "$file" == "$name/"* ]]; then rm -f "${SKILLS_DIR:?}/$file"; fi
    done
    # Tira do SKILL.md a seção que aponta para o arquivo removido acima.
    if [[ "$name" == "vercel-react-best-practices" ]]; then
        awk '/^## /{skip = ($0 == "## Full Compiled Document")} !skip' "$dest/SKILL.md" > "$WORK_DIR/skill.md"
        cp "$WORK_DIR/skill.md" "$dest/SKILL.md"
    fi
    if [[ -f "$PATCHES_DIR/$name.patch" ]]; then
        git -C "$REPO_ROOT" apply "$PATCHES_DIR/$name.patch" \
            || echo "AVISO: o ajuste do kit para $name não se aplica mais. A skill ficou como no upstream; revise $PATCHES_DIR/$name.patch." >&2
    fi

    sha=$(git -C "$clone" rev-parse HEAD)
    echo "$name|$repo|$path|$sha" >> "$NEW_LOCK"
    echo "  ok: $name  <- $repo/$path @ ${sha:0:7}"
done

# Mantém no lock as skills que não foram sincronizadas nesta rodada.
if [[ -f "$LOCK_FILE" ]]; then
    grep -v '^#' "$LOCK_FILE" | while IFS='|' read -r name rest; do
        [[ -z "$name" ]] && continue
        grep -q "^$name|" "$NEW_LOCK" || echo "$name|$rest" >> "$NEW_LOCK"
    done
fi

{
    echo "# Gerado por .specify/scripts/bash/sync-skills.sh — não edite à mão."
    echo "# skill|repositório|caminho|commit"
    sort "$NEW_LOCK"
} > "$LOCK_FILE"

echo "Pronto. Commits registrados em $LOCK_FILE"
