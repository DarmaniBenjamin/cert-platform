import { join } from "node:path";

/**
 * Settings for the remote lab service, from environment variables (deploy/labd-setup.sh writes
 * them to the app's .env). The defaults suit a 1 GB server.
 */
const num = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const config = {
  /** How many students can have a remote lab running at once. */
  maxLabs: num("LABD_MAX_LABS", 6),
  /** A lab with no activity for this long is shut down. */
  idleMinutes: num("LABD_IDLE_MINUTES", 45),
  /** The longest a lab can run in one go. */
  maxHours: num("LABD_MAX_HOURS", 3),
  /** Ports: slot s, device d gets SSH sshBase + s*portsPerSlot + d and HTTPS httpsBase + s*portsPerSlot + d. */
  sshBase: num("LABD_SSH_BASE", 22000),
  httpsBase: num("LABD_HTTPS_BASE", 23000),
  portsPerSlot: num("LABD_PORTS_PER_SLOT", 10),
  /** Where students' SSH and HTTPS connections arrive (0.0.0.0 = every address). */
  listenHost: process.env.LABD_LISTEN ?? "0.0.0.0",
  /** The name or address students connect to. */
  publicHost: process.env.LABD_PUBLIC_HOST ?? "localhost",
  /** The website talks to the service here, with the shared secret. */
  controlPort: num("LABD_CONTROL_PORT", 7071),
  secret: process.env.LABD_SECRET ?? "",
  /** Host keys, certificates and VPN keys live here. */
  dataDir: process.env.LABD_DATA_DIR ?? join(process.cwd(), ".labd"),
  /** The website's own address, checked every minute for the down alert. */
  siteUrl: process.env.LABD_SITE_URL ?? "http://127.0.0.1:3000/",
  /** WireGuard: turned on by deploy/labd-setup.sh --vpn. */
  vpn: {
    enabled: process.env.LABD_VPN === "1",
    endpoint: process.env.LABD_VPN_ENDPOINT ?? "",
    port: num("LABD_VPN_PORT", 51820),
    serverAddress: process.env.LABD_VPN_SERVER_ADDRESS ?? "10.200.0.1",
  },
};
