/*
 * The NOC illustrations. Each one is saved in public/noc/<name>.webp (1600×900 for scenes,
 * 512×512 for people) with a half-size <name>-sm.webp beside it. An image shows only once it's
 * listed in READY, so until then the shift uses a clean placeholder and never requests a
 * missing file.
 *
 * READY maps each image to a short fingerprint of its two files. The fingerprint goes on the
 * image's address (?v=...), so when a picture is replaced under the same filename, its
 * fingerprint changes and returning visitors fetch the new one instead of a cached copy.
 * Replace a picture → update its fingerprint (first 8 hex characters of the SHA-256 of the
 * large file's bytes followed by the small file's bytes).
 */

export type ArtName =
  | "people/marcus"
  | "people/renee"
  | "people/tasha"
  | "week1-mon/01-opening"
  | "week1-mon/02-problem"
  | "week1-mon/03-investigation"
  | "week1-mon/04-discovery"
  | "week1-mon/05-fix"
  | "week1-mon/06-ending"
  | "people/devon"
  | "week1-tue/01-opening"
  | "week1-tue/02-problem"
  | "week1-tue/03-investigation"
  | "week1-tue/04-discovery"
  | "week1-tue/05-fix"
  | "week1-tue/06-ending"
  | "people/kevin"
  | "week1-wed/01-opening"
  | "week1-wed/02-problem"
  | "week1-wed/03-investigation"
  | "week1-wed/04-discovery"
  | "week1-wed/05-fix"
  | "week1-wed/06-ending";

const READY: Record<string, string> = {
  "people/marcus": "8be9413f",
  "people/renee": "4aef540a",
  "people/tasha": "d52f8383",
  "week1-mon/01-opening": "18d3e7ee",
  "week1-mon/02-problem": "dcc07e23",
  "week1-mon/03-investigation": "3aef43df",
  "week1-mon/04-discovery": "2f40db56",
  "week1-mon/05-fix": "97061a4a",
  "week1-mon/06-ending": "aa940cfb",
  "week1-tue/01-opening": "3509e310",
  "week1-tue/02-problem": "30fb0e2e",
  "week1-tue/03-investigation": "f8fb6c2f",
  "week1-tue/04-discovery": "4a6df292",
  "week1-tue/05-fix": "afe83707",
  "week1-tue/06-ending": "66f0fae3",
  "people/devon": "80d4d69c",
  "week1-wed/01-opening": "8812fb60",
  "week1-wed/02-problem": "01eebcc0",
  "week1-wed/03-investigation": "f75cb116",
  "week1-wed/04-discovery": "8f2db030",
  "week1-wed/05-fix": "3d5ad8c7",
  "week1-wed/06-ending": "380a9658",
  "people/kevin": "f6a3c340",
};

/** The image's two sizes, or null while it's still a placeholder. */
export function artSrc(name: string) {
  const version = READY[name];
  if (!version) return null;
  return { full: `/noc/${name}.webp?v=${version}`, small: `/noc/${name}-sm.webp?v=${version}` };
}

/** People who have a portrait (used as their avatar in mail, chat and the guide). */
export const portraitOf = (person: string) => artSrc(`people/${person}`);
