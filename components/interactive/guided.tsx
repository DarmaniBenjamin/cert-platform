"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { Feedback, MONO, SmallButton, Tip, ToolCard } from "./shell";
import { NumberLine } from "./number-line";
import { octets, pick, rand, randomHost, subnetOf, toInt, toIp } from "@/lib/subnet/ipv4";

type Level = "easy" | "medium" | "hard";
const LEVELS: { key: Level; label: string; prefixes: () => number }[] = [
  { key: "easy", label: "Octet 4 (/25–/30)", prefixes: () => rand(25, 30) },
  { key: "medium", label: "Octet 3 (/17–/23)", prefixes: () => rand(17, 23) },
  { key: "hard", label: "Any octet (/9–/30)", prefixes: () => pick([rand(9, 15), rand(17, 23), rand(25, 30)]) },
];
const ORDINAL = ["first", "second", "third", "fourth"];

type Step = { label: string; answer: string; hint: string; why: string; placeholder: string; ip?: boolean };

function makeSteps(ip: string, prefix: number): Step[] {
  const f = subnetOf(ip, prefix);
  const start = Math.floor(f.value / f.block) * f.block;
  return [
    {
      label: `Write /${prefix} as a dotted-decimal mask`,
      answer: toIp(f.mask),
      placeholder: "255.255.x.x",
      hint: "Each full 8 bits is 255. The leftover bits in the next octet are a running total of 128, 64, 32, 16 …",
      why: `${Math.floor(prefix / 8)} full octet(s) of 255, then ${prefix % 8} more bit(s) = ${f.maskOctet}: /${prefix} = ${toIp(f.mask)}.`,
      ip: true,
    },
    {
      label: "Which octet is the interesting one? (1–4)",
      answer: String(f.octet + 1),
      placeholder: "1–4",
      hint: "It's the octet where the mask is neither 255 nor 0.",
      why: `The mask is ${toIp(f.mask)}: octet ${f.octet + 1} (${f.maskOctet}) is the one that isn't 255 or 0.`,
    },
    {
      label: "Block size",
      answer: String(f.block),
      placeholder: "256 − ?",
      hint: "256 minus the mask's value in the interesting octet.",
      why: `256 − ${f.maskOctet} = ${f.block}.`,
    },
    {
      label: "Network address",
      answer: toIp(f.network),
      placeholder: "x.x.x.x",
      hint: `Find the multiple of ${f.block} at or below ${f.value} in the ${ORDINAL[f.octet]} octet.${f.octet < 3 ? " Octets to its right become 0." : ""}`,
      why: `Multiples of ${f.block}: … ${start - f.block >= 0 ? `${start - f.block}, ` : ""}${start}, ${start + f.block} … ${f.value} sits in the block starting at ${start}, so the network is ${toIp(f.network)}.`,
      ip: true,
    },
    {
      label: "Broadcast address",
      answer: toIp(f.broadcast),
      placeholder: "x.x.x.x",
      hint: `The next network minus one.${f.octet < 3 ? " Octets to the right of the interesting one become 255." : ""}`,
      why: `Next network starts at ${start + f.block}, so this one ends at ${start + f.block - 1}: ${toIp(f.broadcast)}.`,
      ip: true,
    },
    {
      label: "First usable host",
      answer: toIp(f.network + 1),
      placeholder: "x.x.x.x",
      hint: "Network address + 1.",
      why: `${toIp(f.network)} + 1 = ${toIp(f.network + 1)}.`,
      ip: true,
    },
    {
      label: "Last usable host",
      answer: toIp(f.broadcast - 1),
      placeholder: "x.x.x.x",
      hint: "Broadcast address − 1.",
      why: `${toIp(f.broadcast)} − 1 = ${toIp(f.broadcast - 1)}.`,
      ip: true,
    },
    {
      label: "Usable hosts in the subnet",
      answer: String(f.hosts),
      placeholder: "2^h − 2",
      hint: `Count the host bits (32 − ${prefix}), then 2 to that power, minus 2.`,
      why: `${f.hostBits} host bits: 2^${f.hostBits} − 2 = ${f.hosts}.`,
    },
  ];
}

const normal = (text: string, ip?: boolean) => (ip ? text.replace(/\s+/g, "") : text.trim().replace(/[,\s]/g, ""));

/** One address, solved one step at a time. A wrong step gets a hint first, then the working. */
export function GuidedTool() {
  const [level, setLevel] = useState<Level>("easy");
  const [problem, setProblem] = useState(() => ({ ip: "192.168.10.77", prefix: 26 }));
  const [step, setStep] = useState(0);
  const [value, setValue] = useState("");
  const [tries, setTries] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [shown, setShown] = useState<{ ok: boolean; text: string } | null>(null);

  const steps = makeSteps(problem.ip, problem.prefix);
  const facts = subnetOf(problem.ip, problem.prefix);
  const done = step >= steps.length;
  const current = steps[step];

  function fresh(nextLevel = level) {
    const prefix = LEVELS.find((item) => item.key === nextLevel)!.prefixes();
    setProblem({ ip: randomHost(prefix), prefix });
    setStep(0);
    setValue("");
    setTries(0);
    setFirstTry(0);
    setShown(null);
  }

  function submit() {
    if (done || !current) return;
    if (shown?.ok || (shown && tries >= 2)) {
      // Moving on after a correct answer, or after the answer was revealed.
      setStep((index) => index + 1);
      setValue("");
      setTries(0);
      setShown(null);
      return;
    }
    if (!value.trim()) return;
    if (normal(value, current.ip) === normal(current.answer, current.ip)) {
      if (tries === 0) setFirstTry((count) => count + 1);
      playSound(step === steps.length - 1 ? "task" : "correct");
      setShown({ ok: true, text: current.why });
    } else {
      playSound("wrong");
      const attempt = tries + 1;
      setTries(attempt);
      setShown({ ok: false, text: attempt === 1 ? `Hint: ${current.hint}` : `The answer is ${current.answer}. ${current.why}` });
    }
  }

  const passed = steps.slice(0, step);

  return (
    <ToolCard
      label="Your turn"
      title="Guided practice: one step at a time"
      intro="Work through the address in order. A wrong answer gets a hint first; a second miss shows the working so you can carry on."
      actions={LEVELS.map((item) => (
        <SmallButton
          key={item.key}
          active={level === item.key}
          onClick={() => {
            setLevel(item.key);
            fresh(item.key);
          }}
        >
          {item.label}
        </SmallButton>
      ))}
    >
      <p style={MONO} className="text-lg font-bold">
        {problem.ip}/{problem.prefix}
      </p>

      {passed.length > 0 && (
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {passed.map((item) => (
            <li key={item.label} className="flex items-baseline justify-between gap-3 rounded-lg border border-border bg-background px-3 py-1.5 text-xs">
              <span className="text-muted">{item.label.replace(/^Write \/\d+ as a dotted-decimal mask$/, "Mask").replace(/ \(1–4\)$/, "").replace(/^Which octet is the interesting one\?$/, "Interesting octet")}</span>
              <span style={MONO} className="font-semibold">
                ✓ {item.answer}
              </span>
            </li>
          ))}
        </ul>
      )}

      {step >= 3 && (
        <div className="mt-4">
          <p className="mb-1 text-xs text-muted">
            Octet {facts.octet + 1}, blocks of {facts.block}:
          </p>
          <NumberLine block={facts.block} value={octets(toInt(problem.ip))[facts.octet]} highlight={step > 3} />
        </div>
      )}

      {!done ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label className="block text-sm font-semibold" htmlFor="guided-step">
            Step {step + 1} of {steps.length}: {current.label}
          </label>
          <input
            id="guided-step"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            readOnly={!!shown?.ok || (!!shown && tries >= 2)}
            placeholder={current.placeholder}
            spellCheck={false}
            autoComplete="off"
            inputMode={current.ip ? "decimal" : "numeric"}
            style={MONO}
            className={`w-full max-w-xs rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-violet-500 ${
              !shown ? "border-border" : shown.ok ? "border-emerald-500" : "border-red-400"
            }`}
          />
          {shown && (
            <Feedback ok={shown.ok}>
              <span className="font-semibold">{shown.ok ? "✓ Right. " : tries >= 2 ? "Here's the working: " : "Not yet. "}</span>
              {shown.text}
            </Feedback>
          )}
          <SmallButton active onClick={submit} disabled={!shown && !value.trim()}>
            {shown?.ok || (shown && tries >= 2) ? (step === steps.length - 1 ? "Finish →" : "Next step →") : shown ? "Try again" : "Check"}
          </SmallButton>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <Feedback ok={firstTry === steps.length}>
            <p className="font-semibold">
              {firstTry === steps.length ? "Perfect: every step right first time." : `Done. ${firstTry} of ${steps.length} steps right first time.`}
            </p>
            <p className="text-xs text-muted">Do a few more until you can get all {steps.length} first time without the hints, then move to the speed round.</p>
          </Feedback>
          <SmallButton active onClick={() => fresh()}>
            New address →
          </SmallButton>
        </div>
      )}
      <div className="mt-4">
        <Tip>Once you know the network, the rest is quick: broadcast = next network − 1, first host = network + 1, last host = broadcast − 1.</Tip>
      </div>
    </ToolCard>
  );
}
