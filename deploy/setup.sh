#!/usr/bin/env bash
# One-time setup of the restricted deploy. Safe to run again.
#
#   sudo bash setup.sh <commit>
#
# - moves the stack from ~deploy/sitecheck to /opt/sitecheck, owned by root
# - lets the GitHub Actions key run only sitecheck-deploy
# - takes "deploy" out of the docker group (that group equals root)
# If a step fails, everything is put back.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 022

REPO=aleksandersarkezi/sitecheck
REF="${1:?usage: setup.sh <commit>}"
OLD=/home/deploy/sitecheck
STACK=/opt/sitecheck
KEYS=/home/deploy/.ssh/authorized_keys
SUDOERS=/etc/sudoers.d/zz-require-password
INVENTORY=/home/deploy/infra-platform/ansible/inventory/hosts.yml
KEY_NAME=github-actions-deploy

[[ "$REF" =~ ^[0-9a-f]{40}$ ]] || { echo "expected a full commit hash" >&2; exit 2; }
[[ "$(id -u)" == 0 ]] || { echo "run with sudo" >&2; exit 1; }
command -v rsync > /dev/null || { echo "rsync is missing" >&2; exit 1; }
[[ "$(passwd -S deploy | cut -d' ' -f2)" == P ]] || { echo "deploy has no password, sudo would lock you out" >&2; exit 1; }
[[ -f "$OLD/docker-compose.yml" || -f "$STACK/docker-compose.yml" ]] || { echo "can't find the stack" >&2; exit 1; }
[[ ! -e "$STACK" || ! -e "$OLD" ]] || { echo "both $OLD and $STACK exist, stopping" >&2; exit 1; }
[[ "$(grep -c "$KEY_NAME" "$KEYS")" == 1 ]] || { echo "expected one $KEY_NAME key in $KEYS" >&2; exit 1; }

BAK="$(mktemp -d)"
moved=no; done_all=no
restore() {
  [[ "$done_all" == yes ]] && { rm -rf "$BAK"; return; }
  set +e
  echo "FAILED, putting everything back ..." >&2
  [[ -f "$BAK/keys" ]] && cat "$BAK/keys" > "$KEYS"
  if [[ -f "$BAK/sudoers" ]]; then install -m 0440 "$BAK/sudoers" "$SUDOERS"; elif [[ -f "$BAK/no-sudoers" ]]; then rm -f "$SUDOERS"; fi
  [[ -f "$BAK/inventory" ]] && cat "$BAK/inventory" > "$INVENTORY"
  [[ -f "$BAK/in-docker" ]] && gpasswd -a deploy docker > /dev/null
  if [[ "$moved" == yes ]]; then
    mv "$STACK" "$OLD" && chown -R deploy:deploy "$OLD"
    [[ -f "$BAK/env" ]] && cat "$BAK/env" > "$OLD/.env"
    (cd "$OLD" && docker compose up -d < /dev/null)
  fi
  rm -rf "$BAK"
  echo "Everything is as it was." >&2
}
trap restore EXIT
trap 'exit 130' INT TERM HUP

echo "== 1/5 Scripts"
for s in deploy update; do
  curl -fsS -o "$BAK/$s" "https://raw.githubusercontent.com/$REPO/$REF/deploy/$s.sh"
  bash -n "$BAK/$s"
  install -m 755 -o root -g root "$BAK/$s" "/usr/local/sbin/sitecheck-$s"
done

echo "== 2/5 Stack in $STACK, owned by root (the site is down for a few seconds)"
if [[ -e "$OLD" ]]; then
  cp -p "$OLD/.env" "$BAK/env"
  moved=yes
  mv "$OLD" "$STACK"
  chown -R -h root:root "$STACK"
  chmod 755 "$STACK"; chmod 600 "$STACK/.env"
  find "$STACK/site" -type d -exec chmod 755 {} + -o -type f -exec chmod 644 {} +
  chmod 644 "$STACK/docker-compose.yml" "$STACK/Caddyfile" "$STACK/sites.txt"
  sed -i "s#$OLD\b#$STACK#g" "$STACK/.env"
  rm -f "$STACK/deploy.sh" "$STACK/.caddyfile.sha256"
fi
cd "$STACK"
docker compose up -d < /dev/null
for _ in $(seq 1 45); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q app)" 2>/dev/null || true)"
  [[ "$status" == healthy ]] && break
  sleep 2
done
[[ "$status" == healthy ]] || { echo "app is not healthy" >&2; exit 1; }

echo "== 3/5 Sudo rule and SSH key"
if [[ -f "$SUDOERS" ]]; then cp "$SUDOERS" "$BAK/sudoers"; else touch "$BAK/no-sudoers"; fi
printf '%s\n' \
  '# The last matching rule wins: a password for everything except the deploy script.' \
  'deploy ALL=(ALL:ALL) PASSWD: ALL' \
  'deploy ALL=(root) NOPASSWD: /usr/local/sbin/sitecheck-deploy' > "$BAK/new-sudoers"
visudo -cf "$BAK/new-sudoers" > /dev/null
install -m 0440 -o root -g root "$BAK/new-sudoers" "$SUDOERS"
cp "$KEYS" "$BAK/keys"
tr -d '\r' < "$KEYS" | awk -v name="$KEY_NAME" '
  index($0, name) {
    for (i = 1; i < NF; i++) if ($i ~ /^(ssh-|ecdsa-|sk-)/) break
    printf "restrict,command=\"/usr/bin/sudo -n /usr/local/sbin/sitecheck-deploy \\\"$SSH_ORIGINAL_COMMAND\\\"\" %s %s %s\n", $i, $(i+1), name
    next
  }
  { print }' > "$BAK/new-keys"
[[ "$(ssh-keygen -lf "$BAK/new-keys" | awk '{print $2}')" == "$(ssh-keygen -lf <(tr -d '\r' < "$KEYS") | awk '{print $2}')" ]] ||
  { echo "the key file would change more than expected" >&2; exit 1; }
cat "$BAK/new-keys" > "$KEYS"

echo "== 4/5 docker group and monitoring paths"
if id -nG deploy | grep -qw docker; then
  touch "$BAK/in-docker"
  gpasswd -d deploy docker > /dev/null
fi
if [[ -f "$INVENTORY" ]] && grep -q "$OLD" "$INVENTORY"; then
  cp "$INVENTORY" "$BAK/inventory"
  sed "s#$OLD\b#$STACK#g" "$BAK/inventory" > "$BAK/new-inventory"
  cat "$BAK/new-inventory" > "$INVENTORY"
fi

echo "== 5/5 Checks"
rc=0; runuser -u deploy -- sudo -k -n /usr/local/sbin/sitecheck-deploy nope < /dev/null 2> /dev/null || rc=$?
[[ "$rc" == 2 ]] || { echo "deploy can't run the deploy script" >&2; exit 1; }
! runuser -u deploy -- sudo -k -n true 2> /dev/null || { echo "sudo works without a password" >&2; exit 1; }
! runuser -u deploy -- docker ps > /dev/null 2>&1 || { echo "deploy can still use docker" >&2; exit 1; }
domain="$(sed -n 's/^ROOT_DOMAIN=//p' .env)"; domain="${domain:-aleksandersarkezi.com}"
ok=no
for _ in $(seq 1 15); do
  if curl -fsS -o /dev/null --max-time 5 --resolve "$domain:443:127.0.0.1" "https://$domain/" 2> /dev/null; then ok=yes; break; fi
  sleep 2
done
[[ "$ok" == yes ]] || { echo "https://$domain/ does not answer" >&2; exit 1; }
done_all=yes
echo "DONE: $domain answers, the deploy key is restricted, deploy is out of the docker group."
