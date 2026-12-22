#!/usr/bin/env bash
# Rebuilds docs/ from the latest main, tests it, and commits the result.
# Run by .github/workflows/publish.yml. Prints published=true if there was something new.
set -euo pipefail
for try in 1 2 3; do
  git fetch -q origin main
  git reset -q --hard origin/main
  node tools/build.js
  npm test
  git add docs
  if git diff --cached --quiet; then echo "Pages already match src/."; echo "published=false" >> "${GITHUB_OUTPUT:-/dev/null}"; exit 0; fi
  git -c user.name="Rus Healy, K2UA" -c user.email=7871082+rusk2ua@users.noreply.github.com commit -q -m "Rebuild site pages"
  if git push -q origin HEAD:main; then echo "published=true" >> "${GITHUB_OUTPUT:-/dev/null}"; exit 0; fi
  echo "main changed while building. Trying again."
done
exit 1
