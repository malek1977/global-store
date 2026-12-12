#!/usr/bin/env bash
# ── Global Store → GitHub push helper ──────────────────────────────
# Requires GitHub CLI (https://cli.github.com) and a one-time login:
#
#   gh auth login            # device flow, no token files
#   gh auth setup-git        # makes git use gh's credential helper
#   ./push.sh
#
# No tokens are stored in this repository, in git config, or in shell history.
# ────────────────────────────────────────────────────────────────────
set -euo pipefail

REPO_URL="https://github.com/malek1977/global-store.git"
cd "$(dirname "$0")"

command -v gh >/dev/null 2>&1 || {
  echo "✗ GitHub CLI (gh) غير مثبّت. ثبّته من https://cli.github.com ثم أعد المحاولة."
  exit 1
}

if ! gh auth status >/dev/null 2>&1; then
  echo "✗ غير مسجّل الدخول. شغّل: gh auth login && gh auth setup-git"
  exit 1
fi

git remote get-url origin >/dev/null 2>&1 \
  && git remote set-url origin "$REPO_URL" \
  || git remote add origin "$REPO_URL"

echo "→ رافع إلى $REPO_URL …"
# TLS verification stays ON (git default). Credentials come from gh.
git push -u origin main

echo
echo "✅ تم الرفع → $REPO_URL"
