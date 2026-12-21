"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { expand6, compress6 } from "@/lib/drills/questions";
import { Feedback, MONO, SmallButton, Tip, ToolCard } from "./shell";
import { pick, rand } from "@/lib/subnet/ipv4";

const SITES = ["2001:db8:acad", "2001:db8:cafe", "2001:db8:1234", "2001:db8:a1", "2001:db8:beef"];
const hex4 = (value: number) => value.toString(16);

function prefixFor(site: string, subnet: number) {
  const groups = expand6(`${site}::`)!.slice(0, 3);
  return `${compress6([...groups, hex4(subnet).padStart(4, "0"), "0000", "0000", "0000", "0000"])}/64`;
}

/** How a /48 site prefix is cut into /64 subnets with the 16-bit subnet ID. */
export function Ipv6PrefixTool() {
  const [site, setSite] = useState("2001:db8:acad");
  const [subnet, setSubnet] = useState(10);
  const [quiz, setQuiz] = useState<{ site: string; subnet: number } | null>(null);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<boolean | null>(null);

  const groups = expand6(`${site}::`)!.slice(0, 3);
  const idHex = hex4(subnet).padStart(4, "0");

  function newQuiz() {
    setQuiz({ site: pick(SITES), subnet: pick([rand(1, 15), rand(16, 255), rand(1, 40)]) });
    setAnswer("");
    setResult(null);
  }

  function check() {
    if (!quiz) return;
    const given = expand6(answer.trim().replace(/\/64$/, ""));
    const expected = expand6(prefixFor(quiz.site, quiz.subnet).replace(/\/64$/, ""));
    const ok = !!given && !!expected && given.join(":") === expected.join(":");
    setResult(ok);
    playSound(ok ? "correct" : "wrong");
  }

  return (
    <ToolCard
      label="Interactive"
      title="Cutting a /48 into /64 subnets"
      intro="A company usually gets a /48. The next 16 bits (the fourth group) are the subnet ID, and every LAN is a /64. Pick a subnet number and watch the prefix change."
      actions={
        <>
          <SmallButton active={!quiz} onClick={() => setQuiz(null)}>
            Explore
          </SmallButton>
          <SmallButton active={!!quiz} onClick={newQuiz}>
            Quiz me
          </SmallButton>
        </>
      }
    >
      {!quiz ? (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-xs text-muted">
              Site prefix (/48)
              <select value={site} onChange={(event) => setSite(event.target.value)} style={MONO} className="mt-1 block rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground">
                {SITES.map((item) => (
                  <option key={item} value={item}>
                    {item}::/48
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-[12rem] flex-1 text-xs text-muted">
              Subnet number <span style={MONO} className="font-semibold text-foreground">{subnet}</span> = hex <span style={MONO} className="font-semibold text-foreground">{hex4(subnet)}</span>
              <input type="range" min={0} max={300} value={subnet} onChange={(event) => setSubnet(Number(event.target.value))} className="mt-2 block w-full accent-violet-600" />
            </label>
          </div>
          <div style={MONO} className="mt-4 overflow-x-auto rounded-xl border border-border bg-background p-3 text-sm">
            <div className="flex min-w-max gap-1">
              {groups.map((group, index) => (
                <span key={index} className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-700 dark:text-violet-300">
                  {group}
                </span>
              ))}
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">{idHex}</span>
              {["0000", "0000", "0000", "0000"].map((group, index) => (
                <span key={index} className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-muted">
                  {group}
                </span>
              ))}
            </div>
            <div className="mt-2 flex min-w-max gap-4 text-[0.6875rem]">
              <span className="text-violet-700 dark:text-violet-300">48-bit site prefix (from the ISP)</span>
              <span className="text-amber-700 dark:text-amber-300">16-bit subnet ID (yours)</span>
              <span className="text-muted">64-bit interface ID (each host)</span>
            </div>
            <p className="mt-3 text-base font-bold">{prefixFor(site, subnet)}</p>
          </div>
          <p className="mt-3 text-xs text-muted">16 bits of subnet ID = 2^16 = 65,536 subnets of /64 in one /48. You will never run out.</p>
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (result !== null) newQuiz();
            else check();
          }}
        >
          <p className="text-sm">
            The site has <span style={MONO} className="font-semibold">{quiz.site}::/48</span>. Write the /64 prefix for subnet number{" "}
            <span style={MONO} className="font-semibold">{quiz.subnet}</span> (decimal).
          </p>
          <input
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            readOnly={result !== null}
            placeholder="2001:db8:…::/64"
            spellCheck={false}
            autoComplete="off"
            style={MONO}
            className={`w-full max-w-sm rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-violet-500 ${result === null ? "border-border" : result ? "border-emerald-500" : "border-red-400"}`}
          />
          {result !== null && (
            <Feedback ok={result}>
              <p className="font-semibold">{result ? "✓ Correct" : `Answer: ${prefixFor(quiz.site, quiz.subnet)}`}</p>
              <p className="text-xs text-muted">
                {quiz.subnet} in hex is {hex4(quiz.subnet)} (
                {quiz.subnet >= 16 ? `${Math.floor(quiz.subnet / 16)} × 16 + ${quiz.subnet % 16}` : "under 16, one hex digit"}). It goes in the fourth group, and the
                rest of the 64-bit prefix is the site prefix.
              </p>
            </Feedback>
          )}
          <SmallButton active onClick={() => (result !== null ? newQuiz() : check())} disabled={result === null && !answer.trim()}>
            {result !== null ? "Next →" : "Check"}
          </SmallButton>
        </form>
      )}
      <div className="mt-4">
        <Tip>The subnet number goes in the fourth group in hex. Subnet 10 is :a:, 16 is :10:, 255 is :ff:. Leading zeros can be dropped.</Tip>
      </div>
    </ToolCard>
  );
}
