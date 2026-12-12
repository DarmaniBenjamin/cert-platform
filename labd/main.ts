import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { config } from "./config";
import { tidy } from "./guard";
import { allLabs, labFor, onStop, startLab, stopLab, sweep, turnedAwayInLastDay, type RemoteLab } from "./labs";
import { lastSnapshot, startMonitor } from "./monitor";
import { listenRestconf } from "./restconf";
import { listenSsh } from "./ssh";
import { dropPeer, vpnConfig, vpnDeviceAddress } from "./vpn";

/**
 * The PassPath remote lab service (systemd unit certpath-labd). It runs students' labs on the
 * server, answers SSH and RESTCONF on their ports, hands out VPN configurations, watches the
 * server's health and emails the admins when something is wrong. The website controls it
 * through a small API on 127.0.0.1, protected by LABD_SECRET.
 */

if (!config.secret || config.secret.length < 24) {
  console.error("LABD_SECRET must be set (24+ characters). Run deploy/labd-setup.sh.");
  process.exit(1);
}

const listeners = new Map<number, { close: () => void }[]>();

onStop((remote) => {
  for (const listener of listeners.get(remote.slot) ?? []) listener.close();
  listeners.delete(remote.slot);
  void dropPeer(remote.slot);
});

function describe(remote: RemoteLab) {
  return {
    labId: remote.labId,
    title: remote.title,
    host: config.publicHost,
    username: remote.username,
    password: remote.password,
    startedAt: remote.startedAt,
    expiresAt: remote.expiresAt,
    lastActive: remote.lastActive,
    idleMinutes: config.idleMinutes,
    vpn: config.vpn.enabled,
    devices: remote.devices.map((device, index) => ({ ...device, vpnAddress: config.vpn.enabled ? vpnDeviceAddress(remote.slot, index) : null })),
    tasks: remote.lab.spec.tasks.map((task) => {
      let done = false;
      try {
        done = !!task.check(remote.lab);
      } catch {
        done = false;
      }
      return { title: task.title, done };
    }),
  };
}

function authorized(req: http.IncomingMessage) {
  const given = Buffer.from(String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(config.secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

async function readJson(req: http.IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
}

const control = http.createServer(async (req, res) => {
  const json = (status: number, body: unknown) => {
    if (res.headersSent) return void res.end();
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };
  if (!authorized(req)) return json(401, { error: "unauthorized" });
  const url = new URL(req.url ?? "/", "http://labd");
  const parts = url.pathname.split("/").filter(Boolean);

  try {
    if (req.method === "GET" && url.pathname === "/stats") {
      const memory = process.memoryUsage();
      return json(200, {
        snapshot: lastSnapshot(),
        labs: { running: allLabs().length, max: config.maxLabs, turnedAway24h: turnedAwayInLastDay() },
        service: { rssMb: Math.round(memory.rss / 1048576), uptimeMinutes: Math.round(process.uptime() / 60), vpn: config.vpn.enabled },
      });
    }

    if (parts[0] === "labs" && parts[1]) {
      const studentId = decodeURIComponent(parts[1]);
      const current = labFor(studentId);
      if (req.method === "GET" && parts[2] === "vpn") {
        if (!current) return json(404, { error: "no lab" });
        if (!config.vpn.enabled) return json(409, { error: "vpn-off" });
        const text = await vpnConfig(current);
        res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
        return res.end(text);
      }
      if (req.method === "GET") return current ? json(200, describe(current)) : json(404, { error: "no lab" });
      if (req.method === "DELETE") {
        if (current) stopLab(current.slot);
        return json(200, { ok: true });
      }
      if (req.method === "POST") {
        const { labId } = await readJson(req);
        const result = startLab(studentId, String(labId ?? ""));
        if (!result.ok) return json(result.reason === "busy" ? 503 : 400, { error: result.reason });
        const remote = result.lab;
        listeners.set(
          remote.slot,
          remote.devices.flatMap((_, index) => [listenSsh(remote, index), listenRestconf(remote, index)])
        );
        return json(200, describe(remote));
      }
    }
    return json(404, { error: "not found" });
  } catch (error) {
    console.error(error);
    return json(500, { error: error instanceof Error ? error.message : "error" });
  }
});

control.listen(config.controlPort, "127.0.0.1", () => {
  console.log(`PassPath lab service: ${config.maxLabs} lab slots, control on 127.0.0.1:${config.controlPort}, students connect to ${config.publicHost}`);
});

setInterval(sweep, 30_000).unref();
setInterval(tidy, 10 * 60_000).unref();
startMonitor();

const shutdown = () => {
  for (const remote of allLabs()) stopLab(remote.slot);
  control.close();
  setTimeout(() => process.exit(0), 500).unref();
};
process.on("SIGTERM", shutdown);
// One bad request mustn't take every student's lab down with it.
process.on("uncaughtException", (error) => console.error("Unexpected error:", error));
process.on("unhandledRejection", (error) => console.error("Unexpected rejection:", error));
process.on("SIGINT", shutdown);
