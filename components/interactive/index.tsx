"use client";

import type { InteractiveName } from "@/lib/interactive";
import { BinaryTool } from "./binary";
import { AndingTool } from "./anding";
import { BlockSizeTool } from "./block-size";
import { CheatSheetTool } from "./cheat-sheet";
import { BoardBuilderTool } from "./board-builder";
import { LpmTool } from "./lpm";
import { BoardTextTool } from "./board-text";
import { GuidedTool } from "./guided";
import { SpeedTool } from "./speed";
import { VlsmTool } from "./vlsm";
import { Ipv6PrefixTool } from "./ipv6-prefix";

/** An "[interactive NAME]" block in a lesson. */
export function InteractiveBlock({ name, kinds }: { name: InteractiveName; kinds: string[] }) {
  switch (name) {
    case "binary":
      return <BinaryTool />;
    case "anding":
      return <AndingTool />;
    case "block-size":
      return <BlockSizeTool />;
    case "cheat-sheet":
      return <CheatSheetTool />;
    case "board-builder":
      return <BoardBuilderTool />;
    case "lpm":
      return <LpmTool />;
    case "board-text":
      return <BoardTextTool />;
    case "guided":
      return <GuidedTool />;
    case "speed":
      return <SpeedTool kinds={kinds} />;
    case "vlsm":
      return <VlsmTool />;
    case "ipv6-prefix":
      return <Ipv6PrefixTool />;
  }
}
