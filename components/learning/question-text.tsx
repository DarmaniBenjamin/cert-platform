/**
 * Question text with optional device output. Text between ``` lines is shown
 * as a terminal block, so exam questions can quote show-command output.
 */
export function QuestionText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/```\n?([\s\S]*?)\n?```/);
  return (
    <div className={className}>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <pre
            key={index}
            className="my-3 overflow-x-auto rounded-md border border-border bg-[#0b1210] px-4 py-3.5 font-mono text-[0.8125rem] leading-7 text-emerald-50 sm:text-[0.875rem]"
          >
            {part}
          </pre>
        ) : part.trim() ? (
          <p key={index} className="whitespace-pre-line">
            {part.trim()}
          </p>
        ) : null
      )}
    </div>
  );
}
