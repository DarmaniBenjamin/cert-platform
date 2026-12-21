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
            className="my-3 overflow-x-auto rounded-md border border-border bg-[#0b1210] px-3 py-3 font-mono text-[0.6875rem] leading-6 text-emerald-50 sm:px-4 sm:py-3.5 sm:text-[0.875rem] sm:leading-7"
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
