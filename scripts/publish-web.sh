#!/usr/bin/env bash
#
# Build the website and publish it to the LearnChineseWeb repository.
#
#   ./scripts/publish-web.sh
#
# The app's source lives in this repository only. The web repository holds the
# built website and nothing else, so there is one copy of the lessons to keep
# up to date rather than two that drift apart. Run this again whenever you want
# the website to catch up with the app.
#
set -euo pipefail

REPO="https://github.com/Amollle/LearnChineseWeb.git"
# The folder the site is served from, so the page can find its own files.
BASE="/LearnChineseWeb"

cd "$(dirname "$0")/.."

echo "==> Building the website"
rm -rf dist
WEB_BASE_URL="$BASE" npx expo export --platform web

# GitHub Pages hides folders beginning with an underscore unless this is here,
# and Expo puts the whole site inside _expo/.
touch dist/.nojekyll

# So that anyone opening the repository knows what it is and is not.
cat > dist/README.md <<'README'
# LearnChinese — website

The built website for **LearnChinese**, the Mandarin learning app.

Everything here is generated. There is no source code in this repository and
nothing in it should be edited by hand: the next publish overwrites all of it.

The app itself — lessons, artwork, every screen — lives in
[LearnChinese](https://github.com/Amollle/LearnChinese), and the phone app is
built from that same source. To update this website, run this in that
repository:

```bash
./scripts/publish-web.sh
```

Speaking practice is the one part that works only in the phone app; the tone
scoring needs raw audio that a browser does not hand back. Everything else —
lessons, writing, quizzes, stories, the panda, badges and the AI partner —
works here.
README

echo "==> Publishing to $REPO"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if ! git clone "$REPO" "$TMP" 2>/dev/null; then
  git init -q "$TMP"
  git -C "$TMP" remote add origin "$REPO"
fi

# Replace the old site rather than merging into it, so files that are no longer
# built do not linger on the website.
find "$TMP" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$TMP"/

git -C "$TMP" add -A
if git -C "$TMP" diff --cached --quiet; then
  echo "==> The website is already up to date — nothing to publish."
  exit 0
fi

git -C "$TMP" -c user.name="LearnChinese" -c user.email="noreply@example.com" \
  commit -q -m "Website built from LearnChinese $(git rev-parse --short HEAD)"
git -C "$TMP" branch -M main
git -C "$TMP" push -q -u origin main

echo "==> Published."
echo "    To put it online: GitHub → LearnChineseWeb → Settings → Pages"
echo "    → Source: Deploy from a branch → Branch: main / (root) → Save"
echo "    It then appears at https://amollle.github.io/LearnChineseWeb/"
