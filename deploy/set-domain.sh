#!/usr/bin/env bash
# PassPath: put the site on its domain with HTTPS (run on the server as root).
#   bash /opt/certpath/app/deploy/set-domain.sh passpath.org you@example.com
#
# Before running it, point the domain at this server: a DNS "A" record for the
# domain (and one for www, if wanted) with this server's IP address.
# It sets the domain in nginx, gets a free HTTPS certificate from Let's Encrypt
# (renewed automatically) and sets the site address used in emails.
# Nothing else changes: the database, students and courses stay as they are.
set -euo pipefail

DB_FILE=/var/lib/certpath/certpath.db
NGINX_SITE=/etc/nginx/sites-available/certpath
APP_USER=certpath

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mxx %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (e.g. sudo bash set-domain.sh passpath.org you@example.com)."
domain=$(printf '%s' "${1:-}" | tr 'A-Z' 'a-z' | sed -e 's#^https\?://##' -e 's#/.*$##' -e 's#^www\.##')
email=${2:-}
[ -n "$domain" ] || die "Give the domain, e.g.: bash set-domain.sh passpath.org you@example.com"
printf '%s' "$domain" | grep -Eq '^([a-z0-9-]+\.)+[a-z]{2,}$' || die "\"$domain\" doesn't look like a domain name."
[ -f "$NGINX_SITE" ] || die "$NGINX_SITE is missing. Run deploy/linode-setup.sh first."
cd /

say "Checking that $domain points to this server"
server_ip=$(curl -fsS -4 --max-time 10 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
domain_ip=$(getent ahostsv4 "$domain" | awk 'NR==1 {print $1}' || true)
www_ip=$(getent ahostsv4 "www.$domain" | awk 'NR==1 {print $1}' || true)
echo "This server:  $server_ip"
echo "$domain:  ${domain_ip:-not found yet}"
echo "www.$domain:  ${www_ip:-not found yet}"
if [ "$domain_ip" != "$server_ip" ]; then
  die "$domain doesn't point here yet. At your domain registrar add an A record: host @ -> $server_ip. DNS can take 5-30 minutes; then run this again."
fi

say "Setting the domain in nginx"
names="$domain"
[ "$www_ip" = "$server_ip" ] && names="$domain www.$domain"
sed -i -E "s#^([[:space:]]*server_name)[[:space:]]+[^;]*;#\1 $names;#" "$NGINX_SITE"
grep -E '^[[:space:]]*server_name' "$NGINX_SITE"
nginx -t
systemctl reload nginx

say "Getting the HTTPS certificate"
command -v certbot >/dev/null || { apt-get update -y && DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx; }
certbot_args=(--nginx --non-interactive --agree-tos --redirect -d "$domain")
[ "$www_ip" = "$server_ip" ] && certbot_args+=(-d "www.$domain")
if [ -n "$email" ]; then certbot_args+=(-m "$email"); else certbot_args+=(--register-unsafely-without-email); fi
certbot "${certbot_args[@]}"

say "Setting the site address to https://$domain"
sudo -u "$APP_USER" sqlite3 "$DB_FILE" \
  "INSERT INTO SiteSetting (key, value, updatedAt) VALUES ('site.url', 'https://$domain', strftime('%Y-%m-%dT%H:%M:%S.000+00:00', 'now'))
   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt;"

sleep 2
code=$(curl -s -o /dev/null -w '%{http_code}' "https://$domain/" || true)
if [ "$code" = "200" ]; then
  say "Done. The site is live at https://$domain"
else
  echo "HTTPS is set up, but https://$domain answered $code. Logs: journalctl -u certpath -n 50" >&2
fi
[ "$www_ip" = "$server_ip" ] || echo "Tip: add an A record for www -> $server_ip and run this again so www.$domain works too."
