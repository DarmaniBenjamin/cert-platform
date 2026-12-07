#!/usr/bin/env bash
# Packetwise: install the latest code you pushed to GitHub, on the server.
#   bash /opt/certpath/app/deploy/update.sh
#
# Backs up the database first, then downloads the code, installs packages,
# adds any new database tables, rebuilds and restarts.
# --no-pull rebuilds the code that is already there (for example after going back a version).
set -euo pipefail

APP_USER=certpath
APP_DIR=/opt/certpath/app

as_app() { sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && $*"; }
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" -eq 0 ] || { echo "Run this as root (e.g. sudo bash update.sh)." >&2; exit 1; }
cd /

branch=$(as_app "git rev-parse --abbrev-ref HEAD")
[ "$branch" = "HEAD" ] && branch=netsim-phase1
say "Backing up the database"
sudo -u "$APP_USER" /usr/local/bin/certpath-backup

before=$(as_app "git rev-parse --short HEAD")
if [ "${1:-}" != "--no-pull" ]; then
  say "Downloading the latest code ($branch)"
  as_app "git fetch origin '$branch' && git reset --hard 'origin/$branch'"
fi
after=$(as_app "git rev-parse --short HEAD")
echo "$before -> $after"

say "Installing packages"
as_app "npm ci --no-audit --no-fund"

say "Adding any new database tables"
as_app "npx prisma migrate deploy && npx prisma generate"

say "Building"
if ! as_app "NODE_ENV=production npm run build"; then
  echo "The build failed. To go back to the version that was running:" >&2
  echo "  sudo -u $APP_USER -H bash -c 'cd $APP_DIR && git reset --hard $before' && bash $APP_DIR/deploy/update.sh --no-pull" >&2
  exit 1
fi

say "Restarting"
systemctl restart certpath
sleep 3
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/ || true)
if [ "$code" = "200" ]; then
  say "Updated to $after and running."
else
  echo "The site answered $code after the update. Logs: journalctl -u certpath -n 50" >&2
  exit 1
fi
