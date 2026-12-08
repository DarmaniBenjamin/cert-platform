import type { ReactNode } from "react";

/** Wraps every page so it fades in each time it opens. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-enter flex min-h-full flex-1 flex-col">{children}</div>;
}
