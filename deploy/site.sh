#!/usr/bin/env bash
# Publishes packages/site to its public address, https://livedit.dhaakon.com.
#
#   deploy/site.sh        tests it, builds it, uploads it, and checks that the address answers with it
#
# It is a static page: the edit bar on it talks to a stand-in inside the page, so nothing of
# livedit runs on that server. If the top of the page changed, refresh the version pictures first:
#   npm run build:site && npm run pictures -w @live-edits/site
#
# Where it goes is in .env (never in git): PUBLIC_SSH (user@server), PUBLIC_KEY (the ssh key)
# and PUBLIC_ROOT (the folder the server serves). deploy/livedit.dhaakon.com.nginx is the site
# as it is first installed on the server.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "There is no .env in $PWD. It needs PUBLIC_SSH, PUBLIC_KEY and PUBLIC_ROOT."; exit 1; }
set -a; . ./.env; set +a
: "${PUBLIC_SSH:?Set PUBLIC_SSH in .env}" "${PUBLIC_KEY:?Set PUBLIC_KEY in .env}" "${PUBLIC_ROOT:?Set PUBLIC_ROOT in .env}"
case "$PUBLIC_ROOT" in */livedit.dhaakon.com) ;; *) echo "PUBLIC_ROOT must end in /livedit.dhaakon.com: files there that are not in the build are deleted."; exit 1 ;; esac

npm run test:site
npm run build:site
from="packages/site/dist"
built="$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' "$from/index.html" | head -1)"
[ -n "$built" ] && [ -f "$from/docs/index.html" ] || { echo "The build in $from is not complete. Nothing was published."; exit 1; }

rsync -az --delete --chmod=D755,F644 -e "ssh -i $PUBLIC_KEY -o BatchMode=yes" "$from/" "$PUBLIC_SSH:$PUBLIC_ROOT/"
served="$(curl -fsS --max-time 20 https://livedit.dhaakon.com/ | grep -o 'assets/index-[A-Za-z0-9_-]*\.js' | head -1 || true)"
if [ "$served" = "$built" ]; then echo "The site is at https://livedit.dhaakon.com"; else echo "The site was uploaded, but https://livedit.dhaakon.com did not answer with it from here (${served:-no page}). Check the address."; exit 1; fi
