/** The public pages' background: a fading grid and three slow glows, fixed behind the content. The page's <main> needs "relative isolate". */
export function Backdrop() {
  return (
    <div aria-hidden className="backdrop">
      <div className="aurora aurora-a" />
      <div className="aurora aurora-b" />
      <div className="aurora aurora-c" />
      <div className="backdrop-grid" />
    </div>
  );
}
