#!/usr/bin/env bash
# Packetwise: set up a fresh Ubuntu 22.04 / 24.04 server (Linode or any VPS).
#
# Run as root on the new server:
#   bash linode-setup.sh
#
# It installs everything (Node.js 22, nginx, SQLite tools, firewall, HTTPS),
# downloads the site from GitHub, creates the database with all its tables
# (or loads your site export), builds the site and starts it as a service that
# restarts on its own and after reboots. Daily database backups are set up too.
#
# If a site export (certpath-site-*.db.gz from `npm run site:export`) is in
# /root, it is offered for import automatically.
#
# Safe to run again: existing settings, the database and backups are kept.
# Answers can also be given as environment variables (CERTPATH_DOMAIN,
# CERTPATH_EMAIL, CERTPATH_REPO, CERTPATH_BRANCH, CERTPATH_IMPORT, GITHUB_TOKEN).
set -euo pipefail

APP_USER=certpath
APP_ROOT=/opt/certpath
APP_DIR=$APP_ROOT/app
DATA_DIR=/var/lib/certpath
DB_FILE=$DATA_DIR/certpath.db
BACKUP_DIR=$DATA_DIR/backups
PORT=3000

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!!  %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mxx  %s\033[0m\n' "$*" >&2; exit 1; }
ask() { # ask VAR "Question" "default"
  local var=$1 question=$2 default=${3:-} answer
  if [ -n "${!var:-}" ]; then return; fi
  if [ -t 0 ]; then
    read -r -p "$question${default:+ [$default]}: " answer
  fi
  printf -v "$var" '%s' "${answer:-$default}"
}
as_app() { sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && $*"; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (e.g. sudo bash linode-setup.sh)."
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || warn "This script is written for Ubuntu; continuing on ${PRETTY_NAME:-unknown}."

say "Packetwise server setup"
echo "Press Enter to accept the value in [brackets]."
ask CERTPATH_DOMAIN "Domain name for the site (e.g. packetwise.com); leave empty to use the server's IP for now" ""
if [ -n "$CERTPATH_DOMAIN" ]; then
  ask CERTPATH_EMAIL "Email for the HTTPS certificate (Let's Encrypt expiry notices)" ""
fi
ask CERTPATH_REPO "GitHub repository" "https://github.com/DarmaniBenjamin/cert-platform.git"
ask CERTPATH_BRANCH "Branch" "netsim-phase1"
if [ -z "${GITHUB_TOKEN+x}" ]; then
  if [ -t 0 ]; then
    read -r -s -p "GitHub token (only for a private repository; leave empty if public): " GITHUB_TOKEN; echo
  else
    GITHUB_TOKEN=""
  fi
fi
if [ -z "${CERTPATH_IMPORT:-}" ]; then
  latest=$(ls -t /root/certpath-site-*.db.gz 2>/dev/null | head -n1 || true)
  if [ -n "$latest" ] && [ ! -f "$DB_FILE" ]; then
    ask CERTPATH_IMPORT "Import this site export? (enter 'no' for an empty site)" "$latest"
  fi
fi
[ "${CERTPATH_IMPORT:-}" = "no" ] && CERTPATH_IMPORT=""
if [ -n "${CERTPATH_IMPORT:-}" ] && [ ! -f "$CERTPATH_IMPORT" ]; then die "Export file not found: $CERTPATH_IMPORT"; fi

# ---------------------------------------------------------------- packages
say "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git gnupg nginx sqlite3 ufw sudo
if [ -n "$CERTPATH_DOMAIN" ]; then apt-get install -y certbot python3-certbot-nginx; fi

node_major=$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || echo 0)
if [ "${node_major:-0}" -lt 20 ]; then
  say "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "Node.js $(node -v), npm $(npm -v)"

# Building the site needs about 2 GB of memory; small plans get a swap file.
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$mem_mb" -lt 2000 ] && ! swapon --show | grep -q .; then
  say "Adding 2 GB of swap (this server has ${mem_mb} MB of memory)"
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------------------------------------------------------------- user and folders
say "Creating the '$APP_USER' user and folders"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --home-dir "$APP_ROOT" --shell /bin/bash "$APP_USER"
mkdir -p "$APP_ROOT" "$DATA_DIR" "$BACKUP_DIR"
chown "$APP_USER:$APP_USER" "$APP_ROOT" "$DATA_DIR" "$BACKUP_DIR"
chmod 750 "$DATA_DIR" "$BACKUP_DIR"

# ---------------------------------------------------------------- code
if [ -n "$GITHUB_TOKEN" ]; then
  # Saved for the app user only, so later updates (deploy/update.sh) can pull too.
  host=$(printf '%s' "$CERTPATH_REPO" | sed -E 's#^https://([^/]+)/.*#\1#')
  printf 'https://x-access-token:%s@%s\n' "$GITHUB_TOKEN" "$host" > "$APP_ROOT/.git-credentials"
  chown "$APP_USER:$APP_USER" "$APP_ROOT/.git-credentials"
  chmod 600 "$APP_ROOT/.git-credentials"
  sudo -u "$APP_USER" -H git config --global credential.helper store
fi

if [ -d "$APP_DIR/.git" ]; then
  say "Updating the code ($CERTPATH_BRANCH)"
  as_app "git fetch origin '$CERTPATH_BRANCH' && git checkout '$CERTPATH_BRANCH' && git reset --hard 'origin/$CERTPATH_BRANCH'"
else
  say "Downloading the code ($CERTPATH_BRANCH)"
  sudo -u "$APP_USER" -H git clone --branch "$CERTPATH_BRANCH" "$CERTPATH_REPO" "$APP_DIR" \
    || die "Could not download the code. If the repository is private, run again with a GitHub token."
fi

# ---------------------------------------------------------------- settings
if [ ! -f "$APP_DIR/.env" ]; then
  say "Writing $APP_DIR/.env"
  printf '# Written by deploy/linode-setup.sh\nDATABASE_URL="file:%s"\n' "$DB_FILE" > "$APP_DIR/.env"
  chown "$APP_USER:$APP_USER" "$APP_DIR/.env"
  chmod 640 "$APP_DIR/.env"
else
  echo "Keeping the existing $APP_DIR/.env"
fi

say "Installing the site's packages (a few minutes)"
as_app "npm ci --no-audit --no-fund"

# ---------------------------------------------------------------- database
if [ -n "${CERTPATH_IMPORT:-}" ]; then
  say "Importing the site export"
  systemctl stop certpath 2>/dev/null || true
  install -o "$APP_USER" -g "$APP_USER" -m 600 "$CERTPATH_IMPORT" "$DATA_DIR/import.db.gz"
  as_app "npm run --silent site:import -- '$DATA_DIR/import.db.gz'"
  rm -f "$DATA_DIR/import.db.gz"
fi

say "Creating or updating the database tables"
as_app "npx prisma migrate deploy && npx prisma generate"
chmod 640 "$DB_FILE"

counts=$(sqlite3 "$DB_FILE" "select (select count(*) from Student)||' students, '||(select count(*) from Admin)||' admins, '||(select count(*) from Course)||' courses, '||(select count(*) from Lesson)||' lessons';")
echo "Database: $DB_FILE ($counts)"

# ---------------------------------------------------------------- build
say "Building the site (a few minutes)"
# Next.js checks the code while building and can need more memory than Node allows by default.
total_mb=$(awk '/MemTotal|SwapTotal/ {sum += $2} END {print int(sum/1024)}' /proc/meminfo)
heap_mb=$(( total_mb * 3 / 4 ))
[ "$heap_mb" -lt 1536 ] && heap_mb=1536
[ "$heap_mb" -gt 4096 ] && heap_mb=4096
as_app "NODE_ENV=production NODE_OPTIONS=--max-old-space-size=$heap_mb npm run build"

# ---------------------------------------------------------------- service
say "Starting Packetwise as a service"
node_bin=$(command -v node)
cat > /etc/systemd/system/certpath.service <<EOF
[Unit]
Description=Packetwise learning platform
After=network.target

[Service]
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
ExecStart=$node_bin $APP_DIR/node_modules/next/dist/bin/next start -H 127.0.0.1 -p $PORT
Restart=always
RestartSec=5
# The app only needs its own folders.
NoNewPrivileges=true
ProtectSystem=full
ReadWritePaths=$DATA_DIR $APP_DIR

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable certpath >/dev/null
systemctl restart certpath

# ---------------------------------------------------------------- daily backups
say "Setting up daily database backups (kept 14 days in $BACKUP_DIR)"
cat > /usr/local/bin/certpath-backup <<EOF
#!/usr/bin/env bash
# Consistent copy of the Packetwise database, safe while the site runs.
set -euo pipefail
cd /
target="$BACKUP_DIR/certpath-\$(date +%Y-%m-%d-%H%M).db"
sqlite3 "$DB_FILE" "VACUUM INTO '\$target'"
gzip -f "\$target"
find "$BACKUP_DIR" -name 'certpath-*.db.gz' -mtime +14 -delete
echo "Backed up to \$target.gz"
EOF
chmod 755 /usr/local/bin/certpath-backup
cat > /etc/systemd/system/certpath-backup.service <<EOF
[Unit]
Description=Packetwise database backup

[Service]
Type=oneshot
User=$APP_USER
ExecStart=/usr/local/bin/certpath-backup
EOF
cat > /etc/systemd/system/certpath-backup.timer <<EOF
[Unit]
Description=Daily Packetwise database backup

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now certpath-backup.timer >/dev/null

# ---------------------------------------------------------------- nginx
say "Configuring nginx"
if [ -n "$CERTPATH_DOMAIN" ]; then
  server_names="$CERTPATH_DOMAIN www.$CERTPATH_DOMAIN"
  default_server=""
else
  server_names="_"
  default_server=" default_server"
fi
# IPv6 too, when the server has it.
listen6=""
if [ -e /proc/net/if_inet6 ]; then listen6="listen [::]:80$default_server;"; fi
cat > /etc/nginx/sites-available/certpath <<EOF
server {
    listen 80$default_server;
    $listen6
    server_name $server_names;

    # Course files can be up to 50 MB.
    client_max_body_size 60m;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_read_timeout 120s;
    }
}
EOF
ln -sf /etc/nginx/sites-available/certpath /etc/nginx/sites-enabled/certpath
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx >/dev/null
systemctl reload nginx || systemctl restart nginx

# ---------------------------------------------------------------- firewall
say "Firewall: allowing SSH, HTTP and HTTPS only"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

# ---------------------------------------------------------------- HTTPS
server_ip=$(curl -fsS -4 --max-time 10 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
https_ok=no
if [ -n "$CERTPATH_DOMAIN" ]; then
  domain_ip=$(getent ahostsv4 "$CERTPATH_DOMAIN" | awk 'NR==1 {print $1}' || true)
  if [ "$domain_ip" = "$server_ip" ]; then
    say "Getting an HTTPS certificate for $CERTPATH_DOMAIN"
    certbot_args=(--nginx --non-interactive --agree-tos --redirect -d "$CERTPATH_DOMAIN")
    if [ "$(getent ahostsv4 "www.$CERTPATH_DOMAIN" | awk 'NR==1 {print $1}' || true)" = "$server_ip" ]; then
      certbot_args+=(-d "www.$CERTPATH_DOMAIN")
    fi
    if [ -n "${CERTPATH_EMAIL:-}" ]; then certbot_args+=(-m "$CERTPATH_EMAIL"); else certbot_args+=(--register-unsafely-without-email); fi
    if certbot "${certbot_args[@]}"; then
      https_ok=yes
    else
      warn "The certificate could not be issued. Fix the DNS and run: certbot --nginx -d $CERTPATH_DOMAIN"
    fi
  else
    warn "$CERTPATH_DOMAIN points to ${domain_ip:-nothing}, not this server ($server_ip)."
    warn "Add a DNS A record for $CERTPATH_DOMAIN -> $server_ip, wait a few minutes, then run: certbot --nginx -d $CERTPATH_DOMAIN"
  fi
fi

# ---------------------------------------------------------------- check
sleep 3
code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)
[ "$code" = "200" ] || warn "The site answered $code on port $PORT. See: journalctl -u certpath -n 50"

if [ "$https_ok" = yes ]; then site="https://$CERTPATH_DOMAIN"; elif [ -n "$CERTPATH_DOMAIN" ]; then site="http://$CERTPATH_DOMAIN"; else site="http://$server_ip"; fi
admins=$(sqlite3 "$DB_FILE" "select count(*) from Admin;")

say "Done. Packetwise is running at $site"
cat <<EOF

  Database      $DB_FILE ($counts)
  Backups       $BACKUP_DIR (daily at 03:30, kept 14 days)
  Code          $APP_DIR (branch $CERTPATH_BRANCH)

  Status        systemctl status certpath
  Logs          journalctl -u certpath -f
  Update        bash $APP_DIR/deploy/update.sh
  Back up now   sudo -u $APP_USER certpath-backup

EOF
if [ "$admins" = "0" ]; then
  if [ -t 0 ]; then
    say "Create the first admin account"
    as_app "npm run --silent admin:create" || warn "Admin not created. Run later: sudo -u $APP_USER -H bash -c 'cd $APP_DIR && npm run admin:create'"
  else
    warn "There is no admin account yet. Create one with:"
    echo "  sudo -u $APP_USER -H bash -c 'cd $APP_DIR && npm run admin:create'"
  fi
fi
echo "Then sign in at $site/admin-login and set the site address in Admin → Settings → Email to $site"
