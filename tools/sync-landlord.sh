#!/usr/bin/env bash
# Copy the preview game onto the main Landlord page, then apply the /landlord/-only differences.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

keep="$(mktemp -d)"
trap 'rm -rf "$keep"' EXIT

# Keep main-page files that the preview does not own.
mkdir -p "$keep/tests"
cp -a landlord/sw.js "$keep/sw.js"
for f in engine.test.js buildings.test.js sim.test.js buying.test.js landing.test.js rent.test.js save.test.js reference.js promote-save.mjs; do
  if [[ -f "landlord/tests/$f" ]]; then cp -a "landlord/tests/$f" "$keep/tests/$f"; fi
done
if [[ -d landlord/tests/audit ]]; then cp -a landlord/tests/audit "$keep/tests/audit"; fi

# Replace landlord/ with the preview, then put the kept files back.
find landlord -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -a landlord-preview/. landlord/
cp -a "$keep/sw.js" landlord/sw.js
mkdir -p landlord/tests
cp -a "$keep/tests/." landlord/tests/

python3 - << 'PY'
from pathlib import Path

index = Path("landlord/index.html")
text = index.read_text()
text = text.replace(
    '  window.LANDLORD_PREVIEW = true;\n  window.LANDLORD_SAVE_KEY = "landlord-preview-save-v1";\n',
    '  window.LANDLORD_SAVE_KEY = "landlord-save-v1";\n',
)
index.write_text(text)

main = Path("landlord/js/main.js")
main_text = main.read_text()
main_text = main_text.replace(
    '\nif (new URLSearchParams(location.search).get("showcase") === "1") {\n  import("./showcase.js?v=polish9y").then((mod) => mod.runShowcase());\n}\n',
    "\n",
)
main.write_text(main_text)

audio = Path("landlord/js/audio.js")
audio.write_text(audio.read_text().replace("landlord-preview-prefs", "landlord-prefs"))

for path in Path("landlord/tests").rglob("*"):
    if path.suffix not in {".mjs", ".js"}:
        continue
    body = path.read_text()
    body = body.replace("http://127.0.0.1:8765/landlord-preview/", "http://127.0.0.1:8765/landlord/")
    body = body.replace("landlord-preview-save-v1", "landlord-save-v1")
    body = body.replace("landlord-preview-prefs", "landlord-prefs")
    path.write_text(body)

play = Path("landlord/tests/preview-play.mjs")
play_text = play.read_text()
play_text = play_text.replace(
    'if (!flags.preview || flags.key !== "landlord-save-v1") throw new Error("preview flags " + JSON.stringify(flags));',
    'if (flags.preview || flags.key !== "landlord-save-v1") throw new Error("main page flags " + JSON.stringify(flags));',
)
play.write_text(play_text)

sw = Path("landlord/sw.js")
sw_text = sw.read_text()
import re
match = re.search(r'const CACHE = "landlord-v(\d+)";', sw_text)
if not match:
    raise SystemExit("service worker cache name missing")
nxt = int(match.group(1)) + 1
sw.write_text(sw_text.replace(match.group(0), f'const CACHE = "landlord-v{nxt}";', 1))
print(f"landlord-v{nxt}")
PY

if rg -n "landlord-preview" landlord; then
  echo "landlord/ still points at the preview" >&2
  exit 1
fi
if rg -n "showcase=1" landlord/js/main.js; then
  echo "showcase hook is still on the main page" >&2
  exit 1
fi
