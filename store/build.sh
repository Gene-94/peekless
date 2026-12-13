#!/usr/bin/env bash
# Builds the Chrome Web Store upload: store/dist/peekless-<version>.zip
# Only the files the extension runs (no README, store assets or tests); the test-page hook in
# sites.js is removed. Run from anywhere: bash store/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json;print(json.load(open("manifest.json"))["version"])')
out="store/dist/peekless-$version.zip"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
files=(manifest.json background.js defaults.js detect.js sites.js content.js content.css custom-content.js
  custom.html custom-page.js picker.js popup.html popup.js vault.html vault.css vault.js vault-frame.js
  icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png)
for f in "${files[@]}"; do mkdir -p "$tmp/$(dirname "$f")"; cp "$f" "$tmp/$f"; done
# Test hook (mock pages on file:/localhost); never active in the extension, but not needed in it.
grep -v '__WAB_TEST_SITE' sites.js > "$tmp/sites.js"
# Every file the manifest and pages refer to must be in the zip.
python3 - "$tmp" <<'PY'
import json, os, re, sys
root = sys.argv[1]; m = json.load(open(f"{root}/manifest.json")); need = set()
for cs in m["content_scripts"]: need |= set(cs.get("js", []) + cs.get("css", []))
need |= set(m["icons"].values()) | set(m["action"]["default_icon"].values())
need |= {m["background"]["service_worker"], m["action"]["default_popup"], m["options_ui"]["page"]}
for page in ("popup.html", "custom.html", "vault.html"):
    need |= set(re.findall(r'(?:src|href)="([^"#:]+\.(?:js|css|png))"', open(f"{root}/{page}").read()))
for js in os.listdir(root):
    if js.endswith(".js"):
        need |= set(re.findall(r'"((?:[\w-]+/)?[\w-]+\.(?:js|css|html))"', open(f"{root}/{js}").read())) - {"index.html"}
missing = sorted(f for f in need if not os.path.exists(f"{root}/{f}"))
if missing: sys.exit(f"missing from the zip: {missing}")
PY
for f in "$tmp"/*.js; do node --check "$f"; done
mkdir -p store/dist
rm -f "$out"
(cd "$tmp" && zip -qrX9 "$OLDPWD/$out" .)
echo "$out ($(du -h "$out" | cut -f1), $(unzip -l "$out" | tail -1 | awk '{print $2}') files)"
