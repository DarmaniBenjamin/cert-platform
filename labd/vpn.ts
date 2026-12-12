import { execFile } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { config } from "./config";
import type { RemoteLab } from "./labs";

/**
 * WireGuard access to remote labs. Each lab slot s owns 10.200.(s+1).0/24: the student's computer
 * is .2, and the lab's devices appear at .10, .11, ... The server's firewall rules (written by
 * deploy/labd-setup.sh --vpn) send SSH, HTTPS and ping for those addresses to the slot's ports and
 * drop everything else, so a student only ever reaches their own lab.
 */

export const vpnDeviceAddress = (slot: number, index: number) => `10.200.${slot + 1}.${10 + index}`;
const peerAddress = (slot: number) => `10.200.${slot + 1}.2`;

const b64 = (b64url: string) => Buffer.from(b64url, "base64url").toString("base64");

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync("x25519");
  const priv = privateKey.export({ format: "jwk" }) as { d: string };
  const pub = publicKey.export({ format: "jwk" }) as { x: string };
  return { privateKey: b64(priv.d), publicKey: b64(pub.x) };
}

/** The root helper only accepts "add <slot> <key>" and "remove <key>" (deploy/labd-setup.sh). */
function helper(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    execFile("sudo", ["-n", "/usr/local/bin/certpath-labd-wg", ...args], { timeout: 10_000 }, (error, _stdout, stderr) => (error ? reject(new Error(stderr || error.message)) : resolve()));
  });
}

const peers = new Map<number, { publicKey: string; privateKey: string }>();

/** Creates (or returns) the WireGuard client configuration for a lab. */
export async function vpnConfig(remote: RemoteLab) {
  if (!config.vpn.enabled) throw new Error("The VPN isn't set up on this server.");
  let peer = peers.get(remote.slot);
  if (!peer) {
    peer = keyPair();
    await helper(["add", String(remote.slot), peer.publicKey]);
    peers.set(remote.slot, peer);
  }
  const serverKey = process.env.LABD_VPN_SERVER_PUBKEY ?? "";
  return [
    "# PassPath remote lab VPN",
    `# Lab: ${remote.title}. Works until the lab ends.`,
    "[Interface]",
    `PrivateKey = ${peer.privateKey}`,
    `Address = ${peerAddress(remote.slot)}/32`,
    "",
    "[Peer]",
    `PublicKey = ${serverKey}`,
    `Endpoint = ${config.vpn.endpoint || config.publicHost}:${config.vpn.port}`,
    `AllowedIPs = 10.200.${remote.slot + 1}.0/24`,
    "PersistentKeepalive = 25",
    "",
  ].join("\n");
}

/** Removes a lab's VPN peer when the lab ends. */
export async function dropPeer(slot: number) {
  const peer = peers.get(slot);
  if (!peer) return;
  peers.delete(slot);
  await helper(["remove", peer.publicKey]).catch((error) => console.error("VPN peer removal failed:", error.message));
}
