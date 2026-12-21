/**
 * Helpers for the admin lesson editor: the content is split into blocks that can
 * be moved, edited or removed, then joined back into the stored text.
 * A block is a section heading, a fenced CLI/correction block, or a run of
 * consecutive non-empty lines (a paragraph, list, note, question with options…).
 */

export function splitBlocks(content: string): string[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) blocks.push(current.join("\n"));
    current = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      flush();
      const fence = [line];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) fence.push(lines[i++]);
      if (i < lines.length) fence.push(lines[i]);
      blocks.push(fence.join("\n"));
      continue;
    }
    if (!trimmed) {
      flush();
      continue;
    }
    if (/^##\s/.test(trimmed) && !trimmed.startsWith("###")) {
      flush();
      blocks.push(line);
      continue;
    }
    current.push(line);
  }
  flush();
  return blocks;
}

export function joinBlocks(blocks: string[]) {
  return blocks.map((block) => block.replace(/\s+$/, "")).filter(Boolean).join("\n\n");
}

export function moveBlock(blocks: string[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= blocks.length) return blocks;
  const next = [...blocks];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** A short human label for the editor's block list. */
export function describeBlock(block: string) {
  const first = block.trim().split("\n")[0];
  if (/^##\s/.test(first) && !first.startsWith("###")) return { kind: "Section", text: first.replace(/^##\s+/, "") };
  if (first.startsWith("###")) return { kind: "Heading", text: first.replace(/^###\s+/, "") };
  if (/^```\s*(correction|solution)/i.test(first)) return { kind: "Correction", text: block.split("\n")[1] ?? "" };
  if (/^```\s*walkthrough/i.test(first)) return { kind: "Packet walk-through", text: first.replace(/^```\s*walkthrough\s*/i, "") };
  if (/^```\s*python/i.test(first)) return { kind: "Python", text: first.replace(/^```\s*python\s*/i, "") || "Runnable code" };
  if (first.startsWith("```")) return { kind: "CLI", text: block.split("\n")[1] ?? "" };
  if (/^!\[/.test(first)) return { kind: "Image", text: first.match(/^!\[([^\]]*)\]/)?.[1] || "Image" };
  if (/^\[task\s+\d+\]$/i.test(first)) return { kind: "Lab task", text: first };
  if (/^\[drill\b/i.test(first)) return { kind: "Drill", text: first };
  if (/^\[interactive\b/i.test(first)) return { kind: "Interactive", text: first };
  if (first.startsWith(">")) return { kind: "Note", text: first.replace(/^>\s?/, "") };
  if (first.startsWith("? ")) return { kind: "Question", text: first.replace(/^\?\s+(\[[^\]]*\]\s+)?/, "").replace(/\s=\s.*$/, "") };
  if (/^[-*]\s/.test(first)) return { kind: "List", text: first.replace(/^[-*]\s+/, "") };
  if (first.startsWith("|")) return { kind: "Table", text: first.replace(/\|/g, " ").trim() };
  return { kind: "Text", text: first };
}

export const SNIPPETS: { label: string; text: string }[] = [
  { label: "Section", text: "## New section" },
  { label: "Heading", text: "### Heading" },
  { label: "Text", text: "Write your explanation here. Use **bold** for key terms and `code` for commands." },
  { label: "List", text: "- First point\n- Second point" },
  { label: "Note", text: "> Note: an important instruction for the student." },
  { label: "CLI example", text: "```cli\nSW1# show interfaces status\n```" },
  { label: "Show correction", text: "```correction\nSW1# show interfaces status\n```" },
  {
    label: "Packet walk-through",
    text: "```walkthrough How PC1 reaches the server\ndevices: PC1 | S1 | R1 | SERVER\n---\nat: PC1 > S1\ntitle: PC1 sends the packet to its gateway\nEthernet: PC1 MAC > R1 MAC\nIP: 192.168.1.10 > 10.0.0.5\ntext: The server is on another network, so the frame goes to the router.\n---\nat: R1 > SERVER\ntitle: R1 forwards it\nEthernet: R1 MAC > SERVER MAC\nIP: 192.168.1.10 > 10.0.0.5\ntext: The router builds a new frame; the IP addresses stay the same.\n```",
  },
  { label: "Python exercise", text: "```python Show the routers' interfaces\n#! lab: auto-branch\n#! expect: GigabitEthernet0/0/0\nfrom netmiko import ConnectHandler\n\nr1 = ConnectHandler(device_type=\"cisco_ios\", host=\"10.0.0.1\", username=\"netadmin\", password=\"Passpath123!\")\nprint(r1.send_command(\"show ip interface brief\"))\nr1.disconnect()\n```" },
  { label: "Short answer", text: "? [question-id] Which device forwards frames inside a LAN? = switch | a switch" },
  { label: "Practice drill", text: "[drill subnet-facts 5]" },
  { label: "Interactive tool", text: "[interactive block-size]" },
  { label: "Multiple choice", text: "? [question-id] At which OSI layer does a switch forward frames?\n( ) Layer 1\n(x) Layer 2\n( ) Layer 3" },
];
