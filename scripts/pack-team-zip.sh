#!/usr/bin/env bash
# Build + zip for internal Load unpacked sharing (stable ID via manifest "key").
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

npm run build:chrome

VERSION="$(node -p "require('./package.json').version")"
OUT_DIR="release"
OUT_ZIP="$OUT_DIR/ewelink-monitor-${VERSION}-team.zip"
mkdir -p "$OUT_DIR"

# Zip contents of dist_chrome (not the folder name) so Load unpacked is one click after unzip.
rm -f "$OUT_ZIP"
(
  cd dist_chrome
  zip -r "../$OUT_ZIP" . -x "*.map" -x ".vite/*" -x "**/.vite/*"
)

python3 - <<'PY'
import base64, hashlib, json
from pathlib import Path
manifest = json.loads(Path("dist_chrome/manifest.json").read_text())
key = manifest.get("key")
if not key:
    raise SystemExit("dist_chrome/manifest.json missing \"key\" — refuse to ship unstable ID")
der = base64.b64decode(key)
digest = hashlib.sha256(der).digest()[:16]
eid = "".join(chr(ord("a") + (b >> 4)) + chr(ord("a") + (b & 0x0F)) for b in digest)
print(f"Extension ID: {eid}")
print(f"eWeLink Redirect URI: https://{eid}.chromiumapp.org")
PY

echo "Wrote $OUT_ZIP"
echo "Share the zip (not extension.pem). Recipients: unzip → Load unpacked that folder."
