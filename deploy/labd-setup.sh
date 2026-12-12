#!/usr/bin/env bash
# PassPath: install the remote lab service (students reach lab routers from their own computer).
#   sudo bash /opt/certpath/app/deploy/labd-setup.sh                 SSH and RESTCONF on ports
#   sudo bash /opt/certpath/app/deploy/labd-setup.sh --vpn           ...plus a WireGuard VPN
#   sudo bash /opt/certpath/app/deploy/labd-setup.sh --max-labs 4    fewer labs at once (default 6)
#   sudo bash /opt/certpath/app/deploy/labd-setup.sh --host 1.2.3.4  the address students connect to
#
# Safe to run again: it keeps the secret and keys it made before and only changes LABD_* settings.
# The service also watches the server and emails every admin when something needs attention.
set -euo pipefail

APP_USER=certpath
APP_DIR=/opt/certpath/app
ENV_FILE=$APP_DIR/.env
DATA=/opt/certpath/labd
UNIT=/etc/systemd/system/certpath-labd.service
HELPER=/usr/local/bin/certpath-labd-wg
FIREWALL=/usr/local/sbin/certpath-labd-fw
SSH_BASE=22000
HTTPS_BASE=23000
PER_SLOT=10
VPN_PORT=51820

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { echo "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (e.g. sudo bash labd-setup.sh)."
[ -f "$ENV_FILE" ] || die "$ENV_FILE is missing. Run deploy/linode-setup.sh first."

vpn=0
max_labs=""
host=""
while [ $# -gt 0 ]; do
  case "$1" in
    --vpn) vpn=1 ;;
    --max-labs) max_labs="${2:-}"; shift ;;
    --host) host="${2:-}"; shift ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

# Read a LABD_* value already in .env; set one (replacing any old line).
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"' || true; }
set_env() {
  local tmp
  tmp=$(mktemp)
  grep -vE "^$1=" "$ENV_FILE" > "$tmp" || true
  printf '%s="%s"\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"
  rm -f "$tmp"
}

[ -n "$max_labs" ] || max_labs=$(get_env LABD_MAX_LABS)
[ -n "$max_labs" ] || max_labs=6
[[ "$max_labs" =~ ^[0-9]+$ ]] && [ "$max_labs" -ge 1 ] && [ "$max_labs" -le 40 ] || die "--max-labs must be a number from 1 to 40."
[ -n "$host" ] || host=$(get_env LABD_PUBLIC_HOST)
[ -n "$host" ] || host=$(curl -4 -s --max-time 5 https://ifconfig.me || hostname -I | awk '{print $1}')
[ -n "$host" ] || die "Couldn't work out this server's public address. Pass it with --host."

last_ssh=$(( SSH_BASE + max_labs * PER_SLOT - 1 ))
last_https=$(( HTTPS_BASE + max_labs * PER_SLOT - 1 ))

say "Settings: $max_labs labs at once, students connect to $host"
secret=$(get_env LABD_SECRET)
[ ${#secret} -ge 24 ] || secret=$(openssl rand -hex 24)
set_env LABD_SECRET "$secret"
set_env LABD_MAX_LABS "$max_labs"
set_env LABD_PUBLIC_HOST "$host"
set_env LABD_DATA_DIR "$DATA"
set_env LABD_SITE_URL "http://127.0.0.1:3000/"
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"
install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$DATA"

if [ ! -e /swapfile ] && [ "$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 1024 ]; then
  say "Adding 2 GB of swap"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if [ "$vpn" = 1 ]; then
  say "Setting up the WireGuard VPN"
  command -v wg >/dev/null || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq wireguard-tools iptables; }
  install -d -m 700 /etc/wireguard
  [ -f /etc/wireguard/labs0.key ] || (umask 077 && wg genkey > /etc/wireguard/labs0.key)
  server_pub=$(wg pubkey < /etc/wireguard/labs0.key)

  # Lab traffic rules: a student's address in slot s (10.200.<s+1>.2) reaches only its own lab's
  # devices (10.200.<s+1>.10 and up), which are forwarded to the lab service's SSH and HTTPS ports.
  cat > "$FIREWALL" <<EOF
#!/usr/bin/env bash
# Written by deploy/labd-setup.sh. Usage: certpath-labd-fw up|down
set -u
down() {
  iptables -t nat -D PREROUTING -i labs0 -j LABD_NAT 2>/dev/null
  iptables -D INPUT -i labs0 -j LABD_IN 2>/dev/null
  iptables -D FORWARD -i labs0 -j DROP 2>/dev/null
  iptables -t nat -F LABD_NAT 2>/dev/null; iptables -t nat -X LABD_NAT 2>/dev/null
  iptables -F LABD_IN 2>/dev/null; iptables -X LABD_IN 2>/dev/null
}
down
[ "\${1:-up}" = down ] && exit 0
iptables -t nat -N LABD_NAT
iptables -N LABD_IN
for s in \$(seq 0 $(( max_labs - 1 ))); do
  for d in \$(seq 0 $(( PER_SLOT - 1 ))); do
    student=10.200.\$((s + 1)).2
    device=10.200.\$((s + 1)).\$((10 + d))
    port=\$((s * $PER_SLOT + d))
    iptables -t nat -A LABD_NAT -s \$student -d \$device -p tcp --dport 22 -j DNAT --to-destination 10.200.0.1:\$(( $SSH_BASE + port ))
    iptables -t nat -A LABD_NAT -s \$student -d \$device -p tcp --dport 443 -j DNAT --to-destination 10.200.0.1:\$(( $HTTPS_BASE + port ))
    iptables -t nat -A LABD_NAT -s \$student -d \$device -p icmp -j DNAT --to-destination 10.200.0.1
  done
done
iptables -A LABD_IN -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A LABD_IN -m conntrack --ctstate DNAT -j ACCEPT
iptables -A LABD_IN -j DROP
iptables -t nat -I PREROUTING -i labs0 -j LABD_NAT
iptables -I INPUT -i labs0 -j LABD_IN
iptables -I FORWARD -i labs0 -j DROP
EOF
  chmod 755 "$FIREWALL"

  cat > /etc/wireguard/labs0.conf <<EOF
# Written by deploy/labd-setup.sh. Students are added and removed by the lab service.
[Interface]
Address = 10.200.0.1/16
ListenPort = $VPN_PORT
PrivateKey = $(cat /etc/wireguard/labs0.key)
PostUp = $FIREWALL up
PostDown = $FIREWALL down
EOF
  chmod 600 /etc/wireguard/labs0.conf

  # The only root action the lab service may take: add or remove one student's VPN key.
  cat > "$HELPER" <<EOF
#!/usr/bin/env bash
# Written by deploy/labd-setup.sh. Usage: certpath-labd-wg add <slot> <public key> | remove <public key>
set -euo pipefail
key_ok() { [[ "\$1" =~ ^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw480]=\$ ]]; }
case "\${1:-}" in
  add)
    [[ "\${2:-}" =~ ^[0-9]{1,2}\$ ]] && [ "\$2" -lt $max_labs ] || { echo "bad slot" >&2; exit 2; }
    key_ok "\${3:-}" || { echo "bad key" >&2; exit 2; }
    exec wg set labs0 peer "\$3" allowed-ips "10.200.\$((\$2 + 1)).2/32" ;;
  remove)
    key_ok "\${2:-}" || { echo "bad key" >&2; exit 2; }
    exec wg set labs0 peer "\$2" remove ;;
  *) echo "usage: \$0 add <slot> <key> | remove <key>" >&2; exit 2 ;;
esac
EOF
  chmod 755 "$HELPER"
  echo "$APP_USER ALL=(root) NOPASSWD: $HELPER" > /etc/sudoers.d/certpath-labd
  chmod 440 /etc/sudoers.d/certpath-labd
  visudo -cf /etc/sudoers.d/certpath-labd >/dev/null || { rm -f /etc/sudoers.d/certpath-labd; die "The sudoers rule didn't check out."; }

  systemctl enable wg-quick@labs0 >/dev/null
  systemctl restart wg-quick@labs0
  command -v ufw >/dev/null && ufw allow "$VPN_PORT/udp" comment "PassPath lab VPN" >/dev/null
  set_env LABD_VPN 1
  set_env LABD_VPN_PORT "$VPN_PORT"
  set_env LABD_VPN_ENDPOINT "$host:$VPN_PORT"
  set_env LABD_VPN_SERVER_PUBKEY "$server_pub"
fi

say "Opening ports $SSH_BASE-$last_ssh (SSH) and $HTTPS_BASE-$last_https (RESTCONF)"
if command -v ufw >/dev/null; then
  ufw allow "$SSH_BASE:$last_ssh/tcp" comment "PassPath lab SSH" >/dev/null
  ufw allow "$HTTPS_BASE:$last_https/tcp" comment "PassPath lab RESTCONF" >/dev/null
fi

say "Installing the service"
node_bin=$(command -v node)
cat > "$UNIT" <<EOF
[Unit]
Description=PassPath remote labs
After=network.target certpath.service

[Service]
User=$APP_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
Environment=NODE_ENV=production
Environment=NODE_OPTIONS=--max-old-space-size=200
ExecStart=$node_bin $APP_DIR/node_modules/tsx/dist/cli.mjs --tsconfig labd/tsconfig.json labd/main.ts
Restart=always
RestartSec=5
# Keeps the labs from crowding out the website on a small server.
MemoryHigh=250M
MemoryMax=300M
ProtectSystem=full
ReadWritePaths=$DATA /var/lib/certpath

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable certpath-labd >/dev/null
systemctl restart certpath-labd
systemctl restart certpath   # the website reads LABD_SECRET at start

sleep 4
if curl -fsS -H "Authorization: Bearer $secret" http://127.0.0.1:7071/stats >/dev/null; then
  say "Remote labs are running"
  echo "Students connect to $host on ports $SSH_BASE-$last_ssh and $HTTPS_BASE-$last_https$([ "$vpn" = 1 ] && echo " and $VPN_PORT/udp")."
  echo "If you use a Linode Cloud Firewall, allow those ports there too."
else
  die "The service didn't answer. Logs: journalctl -u certpath-labd -n 50"
fi
