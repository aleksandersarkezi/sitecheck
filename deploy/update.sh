#!/usr/bin/env bash
# Apply docker-compose.yml, Caddyfile and the server scripts from GitHub.
#
#   sudo sitecheck-update            # from main
#   sudo sitecheck-update <ref>      # from a branch or commit
#
# Automatic deploys never touch these files, because whoever controls them
# controls the server. A person reads the diff here and confirms it.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 022

STACK=/opt/sitecheck
REPO=aleksandersarkezi/sitecheck
REF="${1:-main}"
[[ "$REF" =~ ^[A-Za-z0-9._/-]{1,100}$ ]] || { echo "invalid ref" >&2; exit 2; }
[[ "$(id -u)" == 0 ]] || { echo "run with sudo" >&2; exit 1; }

NEW="$(mktemp -d)"
trap 'rm -rf "$NEW"' EXIT
# A commit hash instead of a branch name, so a cached file can't be served.
SHA="$(curl -fsS -H 'Accept: application/vnd.github.sha' "https://api.github.com/repos/$REPO/commits/$REF")"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "can't resolve $REF" >&2; exit 1; }

# <path in git>:<path on the server>:<mode>
FILES=(
  "docker-compose.yml:$STACK/docker-compose.yml:644"
  "Caddyfile:$STACK/Caddyfile:644"
  "deploy.sh:/usr/local/sbin/sitecheck-deploy:755"
  "update.sh:/usr/local/sbin/sitecheck-update:755"
)
changed=()
for f in "${FILES[@]}"; do
  IFS=: read -r src dst mode <<< "$f"
  name="$(basename "$dst")"
  curl -fsS -o "$NEW/$name" "https://raw.githubusercontent.com/$REPO/$SHA/deploy/$src"
  if ! diff -u --label "server: $dst" --label "git: deploy/$src" "$dst" "$NEW/$name"; then
    changed+=("$f")
  fi
done
if (( ${#changed[@]} == 0 )); then echo "Already up to date with ${SHA::7}."; exit 0; fi

read -rp "Apply these changes? Type yes: " ok
[[ "$ok" == yes ]] || { echo "Nothing was changed."; exit 0; }

cd "$STACK"
exec 9> .deploy.lock
flock -w 300 9 || { echo "a deploy is still running" >&2; exit 1; }
cp -p docker-compose.yml "$NEW/old-compose"; cp -p Caddyfile "$NEW/old-caddyfile"
for f in "${changed[@]}"; do
  IFS=: read -r src dst mode <<< "$f"
  install -m "$mode" -o root -g root "$NEW/$(basename "$dst")" "$dst"
done

# The running containers keep the old files until they are recreated below.
if ! docker compose config -q ||
   ! docker compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile < /dev/null > "$NEW/validate.log" 2>&1; then
  cat "$NEW/validate.log" 2>/dev/null >&2 || true
  cp -p "$NEW/old-compose" docker-compose.yml; cp -p "$NEW/old-caddyfile" Caddyfile
  echo "The new config is not valid, the old one is back and still running." >&2
  exit 1
fi
docker compose up -d --remove-orphans < /dev/null
# A bind-mounted single file is only picked up by a new container.
if ! cmp -s "$NEW/old-caddyfile" Caddyfile; then
  docker compose up -d --force-recreate --no-deps caddy < /dev/null
fi
echo "Done, the server runs the config from ${SHA::7}."
