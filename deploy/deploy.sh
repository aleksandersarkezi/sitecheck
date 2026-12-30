#!/usr/bin/env bash
# Roll out an image tag and the static home page, roll back if it's unhealthy.
#
#   sudo sitecheck-deploy sha-1a2b3c4      # by hand, e.g. to go back to an older build
# Installed on the server as /usr/local/sbin/sitecheck-deploy by setup.sh and
# sitecheck-update.
#
# GitHub Actions can run nothing but this script: its SSH key has a forced
# command, and sudo needs no password for this one file. So a leaked deploy key
# can publish a published image and static files, but can't get a root shell.
# Everything that arrives here (tag and tar on stdin) is treated as hostile.
# Compose file, Caddyfile and this script are never taken from the upload; see
# sitecheck-update.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 022

STACK=/opt/sitecheck
MAX_UPLOAD=$((100 * 1024 * 1024))
REPO_URL=https://github.com/aleksandersarkezi/sitecheck

NEW_TAG="${1:-}"
if [[ ! "$NEW_TAG" =~ ^sha-[0-9a-f]{7,40}$ ]]; then
  echo "invalid tag, expected sha-<commit>" >&2
  exit 2
fi
[[ "$(id -u)" == 0 ]] || { echo "run with sudo" >&2; exit 1; }

cd "$STACK"
[[ -f .env ]] || { echo ".env missing in $STACK" >&2; exit 1; }
exec 9> .deploy.lock
flock -w 300 9 || { echo "another deploy is still running" >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Unpacks as "nobody" into an empty directory: absolute paths, ".." or devices
# in a crafted tar have nothing to write to. Links are refused, because Caddy
# would follow them (e.g. to its certificate keys).
receive_site() {
  [[ -t 0 ]] && return 0
  head -c "$((MAX_UPLOAD + 1))" > "$WORK/upload.tar"
  local size
  size="$(stat -c %s "$WORK/upload.tar")"
  (( size > 0 )) || return 0
  (( size <= MAX_UPLOAD )) || { echo "upload is too big" >&2; exit 1; }
  chmod 711 "$WORK"
  install -d -m 700 -o nobody -g nogroup "$WORK/x"
  runuser -u nobody -- tar -xf - -C "$WORK/x" < "$WORK/upload.tar"
  if [[ -n "$(find "$WORK/x" ! -type f ! -type d -print -quit)" ]] ||
     [[ -n "$(find "$WORK/x" -type f -links +1 -print -quit)" ]]; then
    echo "upload contains links or special files" >&2
    exit 1
  fi
  [[ -f "$WORK/x/site/index.html" ]] || { echo "upload has no site/index.html" >&2; exit 1; }
}

# The upload carries the repo's config only for comparison.
warn_on_drift() {
  local name live
  for name in docker-compose.yml Caddyfile sitecheck-deploy sitecheck-update; do
    [[ -f "$WORK/x/config/$name" ]] || continue
    case "$name" in
      sitecheck-*) live="/usr/local/sbin/$name" ;;
      *) live="$STACK/$name" ;;
    esac
    cmp -s "$WORK/x/config/$name" "$live" ||
      echo "::warning title=Server config differs::$name on the server is not the one in git. Run on the server: sudo sitecheck-update"
  done
}

OLD_TAG="$(grep -E '^IMAGE_TAG=' .env | cut -d= -f2- || true)"
OLD_TAG="${OLD_TAG:-latest}"

set_tag() {
  if grep -qE '^IMAGE_TAG=' .env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env
  else
    echo "IMAGE_TAG=$1" >> .env
  fi
}

wait_healthy() {
  local id status
  for _ in $(seq 1 30); do
    id="$(docker compose ps -q app)"
    status="$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo starting)"
    [[ "$status" == healthy ]] && return 0
    sleep 2
  done
  return 1
}

# Writes "Deployed from commit X on DATE" into the home page footer, between
# the <!-- deploy --> markers. Visitors can see the page really is built from
# a specific commit and click through to it.
stamp() {
  local file="$1" sha="${NEW_TAG#sha-}" when
  when="$(date -u '+%-d %b %Y, %H:%M UTC')"
  sed -i -E "s#<!-- deploy -->.*<!-- /deploy -->#<!-- deploy -->Deployed from commit <a href=\"${REPO_URL}/commit/${sha}\">${sha}</a> on ${when}.<!-- /deploy -->#" "$file"
}

publish_site() {
  if [[ -d "$WORK/x/site" ]]; then
    stamp "$WORK/x/site/index.html"
    rsync -rt --delete --chmod=D755,F644 "$WORK/x/site/" site/
  elif [[ -f site/index.html ]]; then
    stamp site/index.html
  fi
}

receive_site
warn_on_drift

echo "deploying $NEW_TAG (current: $OLD_TAG)"
if ! IMAGE_TAG="$NEW_TAG" docker compose pull --quiet app monitor < /dev/null; then
  echo "can't pull $NEW_TAG, nothing was changed" >&2
  exit 1
fi
set_tag "$NEW_TAG"
if docker compose up -d --remove-orphans < /dev/null && wait_healthy; then
  echo "app is healthy on $NEW_TAG"
  publish_site
  # Keep the disk from filling up with old images.
  docker image prune -f --filter "until=168h" > /dev/null
  exit 0
fi

echo "app did not become healthy, rolling back to $OLD_TAG" >&2
docker compose logs --tail=50 app >&2 || true
set_tag "$OLD_TAG"
docker compose up -d --remove-orphans < /dev/null || true
if wait_healthy; then
  echo "rollback to $OLD_TAG OK" >&2
else
  echo "rollback to $OLD_TAG is unhealthy too, check the server" >&2
fi
exit 1
