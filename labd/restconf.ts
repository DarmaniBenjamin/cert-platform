import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import https from "node:https";
import { join } from "node:path";
import { restconf } from "@/lib/python/bridge";
import { config } from "./config";
import { allowConnection, noteFailure } from "./guard";
import { labInSlot, touch, type RemoteLab } from "./labs";

/**
 * RESTCONF over HTTPS for each device of a running lab, using the same handlers as the in-browser
 * Python lessons. The certificate is self-signed, like a lab router's, so clients use
 * verify=False (or curl -k).
 */

function certificate() {
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  const keyFile = join(config.dataDir, "restconf.key");
  const certFile = join(config.dataDir, "restconf.crt");
  if (!existsSync(certFile)) {
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", keyFile, "-out", certFile, "-days", "3650", "-subj", "/CN=passpath-lab-device"], { stdio: "ignore" });
  }
  return { key: readFileSync(keyFile), cert: readFileSync(certFile) };
}

let tls: { key: Buffer; cert: Buffer } | null = null;

function basicAuth(header: string | undefined): [string, string] | null {
  const match = header?.match(/^Basic\s+(.+)$/i);
  if (!match) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const at = decoded.indexOf(":");
  return at < 0 ? null : [decoded.slice(0, at), decoded.slice(at + 1)];
}

export function listenRestconf(remote: RemoteLab, index: number) {
  tls ??= certificate();
  const endpoint = remote.devices[index];
  const server = https.createServer(tls, (req, res) => {
    const ip = req.socket.remoteAddress ?? "";
    const send = (status: number, body: unknown) => {
      res.writeHead(status, body == null ? {} : { "Content-Type": "application/yang-data+json" });
      res.end(body == null ? undefined : JSON.stringify(body, null, 2));
    };
    if (labInSlot(remote.slot) !== remote) return send(503, { errors: { error: [{ "error-tag": "resource-denied", "error-message": "the lab has ended" }] } });
    if (!req.url?.startsWith("/restconf/")) return send(404, { errors: { error: [{ "error-tag": "invalid-value", "error-message": "uri keypath not found" }] } });
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 64 * 1024) req.destroy();
      else chunks.push(chunk);
    });
    req.on("end", () => {
      touch(remote.slot);
      let body: unknown = null;
      const text = Buffer.concat(chunks).toString("utf8");
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          return send(400, { errors: { error: [{ "error-tag": "malformed-message", "error-message": "the body is not valid JSON" }] } });
        }
      }
      // The bridge finds the device by address, so ask for this device's own address.
      const address = endpoint.address || endpoint.name;
      try {
        const reply = restconf(remote.lab, req.method ?? "GET", `https://${address}${req.url}`, body, basicAuth(req.headers.authorization));
        if (reply.status === 401) noteFailure(ip);
        send(reply.status, reply.body);
      } catch (error) {
        send(500, { errors: { error: [{ "error-tag": "operation-failed", "error-message": error instanceof Error ? error.message : "error" }] } });
      }
    });
  });
  server.on("connection", (socket) => {
    if (!allowConnection(socket.remoteAddress ?? "")) socket.destroy();
  });
  server.on("tlsClientError", () => undefined);
  server.on("error", (error) => console.error(`HTTPS port ${endpoint.httpsPort}:`, error.message));
  server.listen(endpoint.httpsPort, config.listenHost);
  return {
    close: () => {
      server.close();
      server.closeAllConnections?.();
    },
  };
}
