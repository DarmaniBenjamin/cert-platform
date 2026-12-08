import type { ReactNode } from "react";

/** Wraps every page in the student area so it fades in each time it opens. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
