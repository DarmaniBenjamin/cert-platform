import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import ssh2 from "ssh2";
import { config } from "./config";
import { Console } from "./console";
import { labInSlot, touch, type RemoteLab } from "./labs";
import { allowConnection, noteFailure } from "./guard";

/**
 * SSH into the simulated devices: PuTTY, OpenSSH, Netmiko, Paramiko and Ansible all work. Each
 * device of each running lab has its own port; the port decides which device you reach.
 */

const { Server } = ssh2;

function hostKey() {
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  const file = join(config.dataDir, "ssh_host_rsa_key");
  if (!existsSync(file)) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "pkcs1", format: "pem" } });
    writeFileSync(file, privateKey, { mode: 0o600 });
  }
  return readFileSync(file);
}

let key: Buffer | null = null;

type Listener = { close: () => void };

/** Starts the SSH listener for one device of a running lab. */
export function listenSsh(remote: RemoteLab, index: number): Listener {
  key ??= hostKey();
  const endpoint = remote.devices[index];
  const clients = new Set<{ end: () => void }>();
  const server = new Server({ hostKeys: [key], ident: "SSH-2.0-Cisco-1.25" }, (client, info) => {
    let user = "";
    clients.add(client);
    client.on("close", () => clients.delete(client));
    client.on("authentication", (ctx) => {
      const dev = remote.lab.devices[endpoint.device];
      if (ctx.method !== "password") return ctx.reject(["password"]);
      const ok =
        labInSlot(remote.slot) === remote &&
        dev.ios!.cfg.users.some((account) => account.name === ctx.username && (account.secret ?? account.password) === ctx.password);
      if (!ok) {
        noteFailure(info.ip);
        return ctx.reject(["password"]);
      }
      user = ctx.username;
      ctx.accept();
    });

    client.on("ready", () => {
      client.on("session", (accept) => {
        const session = accept();
        const cli = new Console(remote.lab, endpoint.device, user, info.ip);
        let columns = 80;

        session.on("pty", (accept, _reject, details) => {
          columns = details.cols || 80;
          accept?.();
        });
        session.on("window-change", (accept, _reject, details) => {
          columns = details.cols || columns;
          accept?.();
        });

        // ssh host "show version": run one command and close.
        session.on("exec", (accept, _reject, details) => {
          const stream = accept();
          touch(remote.slot);
          const out = cli.exec(details.command);
          stream.write(out.join("\r\n") + "\r\n");
          stream.exit(0);
          stream.end();
        });

        session.on("shell", (accept) => {
          const stream = accept();
          interactive(stream, cli, remote, () => columns);
        });
      });
    });
    client.on("error", () => undefined);
  });

  const socketServer = net.createServer((socket) => {
    if (!allowConnection(socket.remoteAddress ?? "")) return socket.destroy();
    server.injectSocket(socket);
  });
  socketServer.on("error", (error) => console.error(`SSH port ${endpoint.sshPort}:`, error.message));
  socketServer.listen(endpoint.sshPort, config.listenHost);
  return {
    close: () => {
      socketServer.close();
      // Disconnect everyone still logged in to the device.
      for (const client of clients) client.end();
    },
  };
}

type Stream = { write: (data: string) => void; on: (event: string, fn: (data: Buffer) => void) => void; exit: (code: number) => void; end: () => void };

/** A terminal session: line editing, ? help, tab completion, history and Ctrl+Z, like a real VTY. */
function interactive(stream: Stream, cli: Console, remote: RemoteLab, _columns: () => number) {
  let line = "";
  let historyIndex = -1;
  let escape = "";
  const write = (text: string) => stream.write(text.replace(/\r?\n/g, "\r\n"));
  const prompt = () => write(cli.prompt());
  const history: string[] = [];

  write("\r\n");
  prompt();

  const replaceLine = (text: string) => {
    write("\b \b".repeat(line.length));
    line = text;
    write(line);
  };

  const finish = () => {
    write("\r\n");
    stream.exit(0);
    stream.end();
  };

  stream.on("data", (data: Buffer) => {
    if (labInSlot(remote.slot) !== remote) {
      write("\r\n% The lab has ended.\r\n");
      return finish();
    }
    touch(remote.slot);
    for (const char of data.toString("utf8")) {
      if (escape) {
        escape += char;
        if (escape === "\x1b[A" || escape === "\x1b[B") {
          // Up and down arrows walk through this session's history.
          if (history.length) {
            historyIndex = escape === "\x1b[A" ? Math.min(history.length - 1, historyIndex + 1) : Math.max(-1, historyIndex - 1);
            replaceLine(historyIndex < 0 ? "" : history[history.length - 1 - historyIndex]);
          }
          escape = "";
        } else if (escape.length >= 3 || /[A-Za-z~]$/.test(escape.slice(2))) escape = "";
        continue;
      }
      if (char === "\x1b") {
        escape = char;
        continue;
      }
      if (char === "\r" || char === "\n") {
        if (char === "\n" && data.includes(13)) continue;
        const submitted = line;
        line = "";
        historyIndex = -1;
        write("\r\n");
        if (/^\s*(exit|logout|quit|disconnect)\s*$/i.test(submitted) && isExecMode(cli)) return finish();
        const out = cli.submit(submitted).slice(1);
        if (submitted.trim()) history.push(submitted.trim());
        if (out.length) write(out.join("\n") + "\n");
        prompt();
        continue;
      }
      if (char === "\x7f" || char === "\b") {
        if (line) {
          line = line.slice(0, -1);
          write("\b \b");
        }
        continue;
      }
      if (char === "\x03") {
        // Ctrl+C abandons the line.
        line = "";
        write("^C\r\n");
        prompt();
        continue;
      }
      if (char === "\x1a") {
        line = "";
        write("^Z\r\n");
        const out = cli.ctrlZ();
        if (out.length > 1) write(out.slice(1).join("\n") + "\n");
        prompt();
        continue;
      }
      if (char === "\x15") {
        // Ctrl+U clears the line.
        replaceLine("");
        continue;
      }
      if (char === "\x04" && !line) return finish();
      if (char === "\t") {
        const completed = cli.complete(line);
        if (completed !== line) replaceLine(completed);
        continue;
      }
      if (char === "?") {
        write("?\r\n");
        const out = cli.help(line).slice(1);
        if (out.length) write(out.join("\n") + "\n");
        prompt();
        write(line);
        continue;
      }
      if (char >= " ") {
        line += char;
        write(char);
      }
    }
  });
}

function isExecMode(cli: Console) {
  const prompt = cli.prompt();
  return /^[^()]+[#>]$/.test(prompt.trim());
}
