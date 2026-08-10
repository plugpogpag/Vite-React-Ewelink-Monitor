#!/usr/bin/env bash
# Build + zip for Chrome Web Store upload (manifest must NOT include "key").
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

npm run build:chrome

VERSION="$(node -p "require('./package.json').version")"
OUT_DIR="release"
OUT_ZIP="$OUT_DIR/ewelink-monitor-${VERSION}-store.zip"
OUT_UNPACKED="$OUT_DIR/ewelink-monitor-${VERSION}-store"
mkdir -p "$OUT_DIR"

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/ewelink-store.XXXXXX")"
cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

# Stage build output, strip private "key" (Store listing owns the ID).
rsync -a --exclude='*.map' --exclude='.vite' dist_chrome/ "$STAGE/"
python3 - <<PY
import json
from pathlib import Path
path = Path("$STAGE") / "manifest.json"
manifest = json.loads(path.read_text())
if "key" in manifest:
    del manifest["key"]
path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
if "key" in json.loads(path.read_text()):
    raise SystemExit("refusing to pack store zip: manifest still has \"key\"")
print(f"version: {manifest.get('version')}")
print("manifest.key: removed (Chrome Web Store)")
print("Extension ID (listing): djagojeiaclpncaokbconnjadlgcjmhm")
print("eWeLink Redirect URI: https://djagojeiaclpncaokbconnjadlgcjmhm.chromiumapp.org")
PY

rm -f "$OUT_ZIP"
(
  cd "$STAGE"
  zip -r "$ROOT/$OUT_ZIP" . -x "*.map" -x ".vite/*" -x "**/.vite/*"
)

rm -rf "$OUT_UNPACKED"
mkdir -p "$OUT_UNPACKED"
rsync -a "$STAGE/" "$OUT_UNPACKED/"

echo "Wrote $OUT_ZIP"
echo "Unpacked copy: $OUT_UNPACKED"
echo "Upload the zip to Chrome Web Store (Developer Dashboard)."
