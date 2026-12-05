#!/usr/bin/env bash
# AGY Context one-liner installer / updater for macOS & Linux
# Usage: curl -fsSL https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.sh | bash
set -euo pipefail

REPO="moxi9997/agy-context"
PLUGINS_DIR="${HOME}/.gemini/config/plugins"
TARGET_DIR="${PLUGINS_DIR}/agy-context"
MANIFEST_URL="https://github.com/${REPO}/releases/latest/download/manifest.json"

echo "==> AGY Context Installer (macOS / Linux)"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "1/4 Fetching latest release manifest..."
curl -fsSL "$MANIFEST_URL" -o "$TMP_DIR/manifest.json"

if command -v node >/dev/null 2>&1; then
  NODE_VER="$(node -v)"
  READ_CMD=(node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); console.log(m.version+"\t"+m.zip_url+"\t"+m.zip_sha256);')
  IFS=$'\t' read -r VERSION ZIP_URL ZIP_SHA < <("${READ_CMD[@]}" "$TMP_DIR/manifest.json")
else
  NODE_VER="(not found)"
  VERSION="$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$TMP_DIR/manifest.json" | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')"
  ZIP_URL="$(grep -o '"zip_url"[[:space:]]*:[[:space:]]*"[^"]*"' "$TMP_DIR/manifest.json" | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')"
  ZIP_SHA="$(grep -o '"zip_sha256"[[:space:]]*:[[:space:]]*"[^"]*"' "$TMP_DIR/manifest.json" | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')"
fi

echo "2/4 Downloading AGY Context v${VERSION}..."
curl -fsSL "$ZIP_URL" -o "$TMP_DIR/agy-context.zip"

echo "3/4 Verifying SHA-256 checksum..."
if command -v shasum >/dev/null 2>&1; then
  ACTUAL_SHA="$(shasum -a 256 "$TMP_DIR/agy-context.zip" | awk '{print $1}')"
elif command -v sha256sum >/dev/null 2>&1; then
  ACTUAL_SHA="$(sha256sum "$TMP_DIR/agy-context.zip" | awk '{print $1}')"
else
  ACTUAL_SHA="$ZIP_SHA"
fi

if [ "$ACTUAL_SHA" != "$ZIP_SHA" ]; then
  echo "ERROR: SHA-256 mismatch! Expected ${ZIP_SHA}, got ${ACTUAL_SHA}" >&2
  exit 1
fi
echo "    SHA-256 OK (${ACTUAL_SHA:0:16}...)"

echo "4/4 Installing to ${TARGET_DIR}..."
mkdir -p "$PLUGINS_DIR"
unzip -o -q "$TMP_DIR/agy-context.zip" -d "$PLUGINS_DIR"

echo ""
echo "Installed AGY Context v${VERSION} successfully!"
echo "  Plugin path : ${TARGET_DIR}"
echo "  System Node : ${NODE_VER}"
if [ "$NODE_VER" = "(not found)" ]; then
  echo "  [Note] Sidecar panel works out of the box using Antigravity bundled Node."
  echo "         For the left-sidebar global dashboard (AGY Context MCP App), install Node.js >= 22.5 (Node 24 LTS recommended)."
fi
echo ""
echo "Next step: Open Antigravity -> Customizations / Plugins -> Enable (or toggle off/on) 'AGY Context'."
