import type { Echo } from "@/lib/netsim/lab";

/**
 * Makes the lab terminal behave like a real console: the simulator answers a
 * command instantly, and this turns that answer into frames shown over time,
 * the way real devices print it. A ping prints its ! and . one at a time (a
 * timeout really takes two seconds), Windows ping prints a reply a second,
 * tracert prints hop by hop, "Building configuration..." waits before [OK],
 * and log messages such as %LINK-3-UPDOWN arrive a moment after the command.
 * Anything else appears at once, as it does on a real device.
 */

/**
 * echo: this frame prints one ping echo result, and echoMs is how long that echo itself took
 * (without the short pause before a ping starts). The live topology uses these to move its
 * packet dot in step with the terminal.
 */
export type Frame = { delay: number; lines: string[]; echo?: "ok" | "fail"; echoMs?: number };



/** Real-device timings, in milliseconds. */
export const TIMING = {
  iosReply: 140, // each ! in an IOS ping
  iosTimeout: 2000, // each . (IOS waits 2 seconds per echo)
  pcReply: 1000, // Windows ping sends one echo a second
  pcTimeout: 3000, // "Request timed out." (Windows waits about 4 s; slightly shortened)
  hop: 350, // tracert/traceroute hop that answers
  hopTimeout: 2500, // tracert hop of "* * *"
  build: 900, // Building configuration... [OK]
  keys: 1300, // RSA key generation
  renew: 1600, // ipconfig /renew talking to the DHCP server
  log: 600, // a link or protocol log message after a change
  configLog: 200, // %SYS-5-CONFIG_I, printed almost at once
  think: 250, // a pause before a ping or trace starts sending
};

const IOS_PING_RESULT = /^[!.UQM&?]+$/;
const SYSLOG = /^%[A-Z0-9_]+-\d-[A-Z0-9_]+:/;

/** Frames for one command's output. The first frame has no delay; an empty list means "show it all now". */
export function buildFrames(command: string, output: string[], options: { reply?: number } = {}): Frame[] {
  // How long one answered echo takes. The console makes it longer on bigger topologies so the
  // packet can be seen crossing the drawing; the terminal and the drawing then finish together.
  const iosReply = Math.max(options.reply ?? TIMING.iosReply, TIMING.iosReply);
  const pcReply = Math.max(options.reply ?? TIMING.pcReply, TIMING.pcReply);
  const cmd = command.trim().toLowerCase();
  const frames: Frame[] = [];
  const shown: string[] = [];
  let pending = 0;

  const push = (delay: number, echo?: "ok" | "fail") => {
    frames.push({ delay: pending + delay, lines: [...shown], ...(echo ? { echo, echoMs: delay } : {}) });
    pending = 0;
  };

  const isRenew = /^ipconfig\s+\/renew/.test(cmd);
  let renewWaited = false;
  let animated = false;

  for (let index = 0; index < output.length; index++) {
    const line = output[index];

    // IOS ping: the line of ! and . grows one echo at a time.
    if (IOS_PING_RESULT.test(line) && line.length <= 20 && /\bping\b|^p\w*\s/.test(cmd)) {
      animated = true;
      pending += TIMING.think;
      for (let char = 1; char <= line.length; char++) {
        if (char === 1) shown.push(line.slice(0, 1));
        else shown[shown.length - 1] = line.slice(0, char);
        const answered = line[char - 1] === "!";
        push(answered ? iosReply : TIMING.iosTimeout, answered ? "ok" : "fail");
      }
      continue;
    }

    // Windows ping: one line a second, a timeout takes longer.
    if (/^Reply from /.test(line) || /^Request timed out\.$/.test(line) || /^Destination host unreachable\.$/.test(line)) {
      animated = true;
      shown.push(line);
      const answered = /^Reply from .*time[<=]/.test(line);
      push(answered ? pcReply : TIMING.pcTimeout, answered ? "ok" : "fail");
      continue;
    }

    // tracert / traceroute hops.
    if (/^\s*\d+\s/.test(line) && /^(tracert|traceroute|trace|tr)\b/.test(cmd)) {
      animated = true;
      shown.push(line);
      push(/\*\s+\*|Request timed out/.test(line) ? TIMING.hopTimeout : TIMING.hop);
      continue;
    }

    // Saving: "Building configuration..." then [OK].
    if (line === "[OK]" && output[index - 1] === "Building configuration...") {
      animated = true;
      shown.push(line);
      push(TIMING.build);
      continue;
    }

    // RSA keys take a moment to generate.
    if (/^% Generating \d+ bit RSA keys/.test(line)) {
      animated = true;
      shown.push(line);
      push(0);
      pending += TIMING.keys;
      continue;
    }

    // Log messages arrive just after the change that caused them.
    if (SYSLOG.test(line)) {
      animated = true;
      shown.push(line);
      push(/^%SYS-5-CONFIG_I/.test(line) ? TIMING.configLog : TIMING.log);
      continue;
    }

    // ipconfig /renew: the PC waits for the DHCP server before printing anything.
    if (isRenew && !renewWaited && index > 0 && line.trim()) {
      renewWaited = true;
      animated = true;
      pending += TIMING.renew;
    }

    shown.push(line);
    // Lines that need no wait join the current frame (or start the first one).
    if (pending || !frames.length) push(0);
    else frames[frames.length - 1].lines = [...shown];
  }

  return animated ? frames : [];
}

/** The echoes in a set of frames, in milliseconds from when the first frame is shown. */
export function echoSchedule(frames: Frame[]): Echo[] {
  const echoes: Echo[] = [];
  let at = 0;
  for (const frame of frames) {
    at += frame.delay;
    if (frame.echo) echoes.push({ start: at - (frame.echoMs ?? 0), end: at, ok: frame.echo === "ok" });
  }
  return echoes;
}

/** How long one answered echo takes on the terminal for a path crossing this many devices. */
export function replyTime(devices: number) {
  const legs = Math.max(devices - 1, 1) * 2; // there and back
  return Math.min(Math.max(legs * 140, 500), 1200);
}
