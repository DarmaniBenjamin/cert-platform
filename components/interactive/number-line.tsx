import { MONO } from "./shell";

/**
 * The interesting octet drawn as a ruler from 0 to 256, cut into blocks,
 * with the address's value marked and its block highlighted.
 */
export function NumberLine({ block, value, showValue = true, highlight = true }: { block: number; value: number; showValue?: boolean; highlight?: boolean }) {
  const count = 256 / block;
  const start = Math.floor(value / block) * block;
  // With many small blocks only some starts get a label, so the ruler stays readable.
  const every = count <= 8 ? 1 : count <= 16 ? 2 : count <= 32 ? 4 : count <= 64 ? 8 : 32;
  return (
    <div className="select-none">
      <div className="relative h-10 overflow-hidden rounded-lg border border-border bg-background">
        {Array.from({ length: count }, (_, index) => {
          const left = (index * block * 100) / 256;
          const mine = highlight && index * block === start;
          return (
            <div
              key={index}
              className={`absolute inset-y-0 border-l border-foreground/20 ${mine ? "bg-violet-500/30" : index % 2 ? "bg-foreground/[0.04]" : ""}`}
              style={{ left: `${left}%`, width: `${(block * 100) / 256}%` }}
            />
          );
        })}
        {showValue && (
          <div className="absolute inset-y-0 w-0.5 bg-amber-500" style={{ left: `${((value + 0.5) * 100) / 256}%` }}>
            <span style={MONO} className="absolute -top-0.5 left-1 rounded bg-amber-500 px-1 text-[0.625rem] font-bold leading-4 text-white">
              {value}
            </span>
          </div>
        )}
      </div>
      <div className="relative mt-1 h-4">
        {Array.from({ length: count + 1 }, (_, index) =>
          index % every === 0 || index === count ? (
            <span
              key={index}
              style={{ ...MONO, left: `${(index * block * 100) / 256}%` }}
              className={`absolute -translate-x-1/2 text-[0.625rem] ${highlight && index * block === start ? "font-bold text-violet-700 dark:text-violet-300" : "text-muted"}`}
            >
              {index * block}
            </span>
          ) : null
        )}
      </div>
    </div>
  );
}
