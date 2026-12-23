"use client";

import { useState } from "react";
import type { Lab } from "@/lib/netsim/lab";

const FONT = { fontFamily: "var(--font-code), ui-monospace, monospace" };

/**
 * A PC's IP settings, laid out like Windows' "Internet Protocol Version 4 (TCP/IPv4) Properties"
 * window (and Packet Tracer's IP Configuration). Students set a PC's address here instead of
 * typing Windows commands, which the CCNA doesn't test. ipconfig in the Command Prompt shows
 * the result.
 */
export function PcIpSettings({ lab, deviceId, onChange }: { lab: Lab; deviceId: string; onChange: () => void }) {
  const pc = lab.devices[deviceId].pc!;
  const [dhcp, setDhcp] = useState(!!pc.dhcp);
  const [ip, setIp] = useState(pc.dhcp ? "" : pc.ip);
  const [mask, setMask] = useState(pc.dhcp ? "" : pc.mask);
  const [gateway, setGateway] = useState(pc.dhcp ? "" : pc.gateway);
  const [dns, setDns] = useState(pc.dhcp ? "" : pc.dns);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    const error = lab.setIpSettings(deviceId, { dhcp, ip, mask, gateway, dns });
    if (error) {
      setMessage({ ok: false, text: error });
      return;
    }
    const now = lab.devices[deviceId].pc!;
    setMessage({
      ok: true,
      text: dhcp
        ? now.ip.startsWith("169.254.")
          ? `Saved. No DHCP server answered, so Windows gave itself ${now.ip} (APIPA).`
          : `Saved. DHCP gave this PC ${now.ip} ${now.mask}, gateway ${now.gateway || "none"}.`
        : "Saved. Run ipconfig in the Command Prompt to check it.",
    });
    onChange();
  }

  const field = (label: string, value: string, set: (value: string) => void, placeholder: string) => (
    <label className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-xs sm:grid-cols-[10rem_1fr]">
      <span className={dhcp ? "text-white/35" : "text-white/80"}>{label}</span>
      <input
        value={value}
        onChange={(event) => {
          set(event.target.value);
          setMessage(null);
        }}
        disabled={dhcp}
        placeholder={placeholder}
        inputMode="decimal"
        spellCheck={false}
        autoComplete="off"
        style={FONT}
        className="w-full max-w-[13rem] rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-emerald-400 disabled:opacity-40"
      />
    </label>
  );

  return (
    <div className="h-full overflow-y-auto bg-[#0b1210] p-5 text-white sm:p-6">
      <form
        className="max-w-md space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div>
          <p className="text-sm font-semibold">{lab.displayName(deviceId)} · IP settings</p>
          <p className="mt-0.5 text-[0.6875rem] text-white/45">Ethernet adapter · Internet Protocol Version 4 (TCP/IPv4)</p>
        </div>

        <fieldset className="space-y-2 text-xs">
          <label className="flex items-center gap-2.5">
            <input type="radio" name={`ip-${deviceId}`} checked={dhcp} onChange={() => { setDhcp(true); setMessage(null); }} className="accent-emerald-500" />
            Obtain an IP address automatically (DHCP)
          </label>
          <label className="flex items-center gap-2.5">
            <input type="radio" name={`ip-${deviceId}`} checked={!dhcp} onChange={() => { setDhcp(false); setMessage(null); }} className="accent-emerald-500" />
            Use the following IP address (static)
          </label>
        </fieldset>

        <div className="space-y-2.5 rounded-lg border border-white/10 p-3.5">
          {field("IPv4 address", ip, setIp, "192.168.1.10")}
          {field("Subnet mask", mask, setMask, "255.255.255.0")}
          {field("Default gateway", gateway, setGateway, "192.168.1.1")}
          {field("DNS server", dns, setDns, "optional")}
        </div>

        {message && (
          <p className={`rounded-md px-3 py-2 text-xs ${message.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-red-500/15 text-red-200"}`}>{message.text}</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="rounded-md bg-emerald-500 px-5 py-2 text-xs font-semibold text-black transition hover:bg-emerald-400">
            Save
          </button>
          <span className="text-[0.6875rem] text-white/45">
            Now: {pc.ip ? `${pc.ip} ${pc.mask}` : "no address"}
            {pc.gateway ? `, gateway ${pc.gateway}` : ""}
            {pc.dhcp ? " (DHCP)" : ""}
          </span>
        </div>
      </form>
    </div>
  );
}
