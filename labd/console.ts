import type { Lab } from "@/lib/netsim/lab";
import type { Device, IosSession, Pending } from "@/lib/netsim/types";
import { iosComplete, iosCtrlZ, iosHelp, iosPrompt } from "@/lib/netsim/ios/engine";

/**
 * One remote login to one simulated device. Each SSH session has its own mode, interface
 * selection, history and pending prompt, like separate VTY lines on a real router, so two
 * people (or a person and a script) on the same device don't trip over each other.
 */
export class Console {
  private session: IosSession;
  private pending: Pending | null = null;

  constructor(
    private readonly lab: Lab,
    readonly deviceId: string,
    user: string,
    from: string
  ) {
    const dev = this.device;
    // A privilege-15 login lands in privileged EXEC, as local users with privilege 15 do on IOS.
    this.session = { ...structuredClone(dev.ios!.session), mode: "priv", ifSel: [], history: [], vty: true, vtyUser: user, vtyFrom: from };
  }

  get device(): Device {
    return this.lab.devices[this.deviceId];
  }

  /** Runs fn as this login: the device's console state is swapped out, then put back. */
  private as<T>(fn: (dev: Device) => T): { result: T; output: string[] } {
    const dev = this.device;
    const ios = dev.ios!;
    const saved = { screen: dev.screen, pending: dev.pending, session: ios.session };
    dev.screen = [];
    dev.pending = this.pending;
    ios.session = this.session;
    try {
      const result = fn(dev);
      return { result, output: dev.screen };
    } finally {
      this.session = ios.session;
      this.pending = dev.pending;
      dev.screen = saved.screen;
      dev.pending = saved.pending;
      ios.session = saved.session;
    }
  }

  prompt() {
    return this.as((dev) => (this.pending ? this.pending.prompt : iosPrompt(dev))).result;
  }

  /** Submits one line; returns everything printed after the echoed line, up to and including the next prompt. */
  submit(line: string) {
    const { output } = this.as((dev) => this.lab.submit(dev.id, line));
    return output;
  }

  help(input: string) {
    return this.as((dev) => iosHelp(this.lab, dev, input)).output;
  }

  complete(input: string) {
    return this.as((dev) => iosComplete(dev, input)).result;
  }

  ctrlZ() {
    return this.as((dev) => iosCtrlZ(dev)).output;
  }

  /** Runs a command for a non-interactive "ssh host command" and returns its output. */
  exec(command: string) {
    const out = this.submit(command);
    return out.slice(1).filter((line, index, all) => !(index === all.length - 1 && /[#>]\s*$/.test(line)));
  }
}
