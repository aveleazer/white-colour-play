#!/usr/bin/env bash
# White Colour fork: build the game and assemble the deploy folder out/ with
# only what the mode needs: the page, the bundles, the CSS and the snooker
# table model. Upstream sounds, images and other pages are left out (their
# origin is not recorded), and the bundle is built with the network switched
# off (WC_OFFLINE in webpack.config.js).
#
# Usage: scripts/build-whitecolour.sh   (YARN="yarn" to use a global yarn)
set -euo pipefail

cd "$(dirname "$0")/.."
YARN=${YARN:-"corepack yarn"}
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

$YARN install --immutable
$YARN build

OUT=out
# Empty the folder rather than delete it: a local static server started inside
# out/ keeps serving the same directory after a rebuild.
mkdir -p "$OUT"
find "$OUT" -mindepth 1 -delete
mkdir -p "$OUT/css" "$OUT/models"

cp dist/whitecolour.html "$OUT/index.html"
cp dist/whitecolour-defaults.js "$OUT/"
for js in three_core three_module three_examples messaging index; do
  cp "dist/$js.js" "$OUT/"
done
for css in fonts index aiminputs powerinput notification chat menu wood whitecolour; do
  cp "dist/css/$css.css" "$OUT/css/"
done
cp dist/models/snooker.min.gltf dist/models/snooker.min.bin "$OUT/models/"
cp LICENSE "$OUT/LICENSE.txt"

# The minified bundles drop the licence headers of the MIT dependencies; ship
# their notices next to them.
{
  echo "Third-party components bundled in this build."
  echo "@tailuge/messaging (by tailuge) is GPL-3.0, like the game: see LICENSE.txt."
  for dep in three interactjs fflate jsoncrush; do
    version=$(node -p "require('./node_modules/$dep/package.json').version")
    echo
    echo "=== $dep $version (MIT) ==="
    cat "node_modules/$dep/LICENSE"
  done
} > "$OUT/THIRD-PARTY-NOTICES.txt"

# Cloudflare Pages headers: same policy as the page's CSP meta, enforced by
# the server too.
cat > "$OUT/_headers" <<'HEADERS'
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cloudflareinsights.com; media-src 'self' blob:; worker-src 'self' blob:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
HEADERS

# Refuse to finish if the page itself still loads anything from outside.
if grep -l -E "billiards-network\.onrender\.com|scoreboard-tailuge|fonts\.gstatic" "$OUT"/index.html >/dev/null; then
  echo "build-whitecolour: index.html references an external service" >&2
  exit 1
fi

echo "build-whitecolour: $OUT/ ready ($(du -sh "$OUT" | cut -f1))"
