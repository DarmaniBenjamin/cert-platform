"use client";

import { useEffect, useRef } from "react";

type Node = { x: number; y: number; pulse: number; size: number; fade: number };
type Link = { a: number; b: number };
type Packet = { link: number; t: number; speed: number; back: boolean };

/**
 * A living network behind the landing page's intro: routers joined by links, with packets
 * travelling between them. Links near the pointer light up. It is kept cheap on purpose: it draws
 * 30 times a second at a modest resolution, stops when it is off screen or the tab is hidden, and
 * draws a single still frame for visitors who ask for less motion.
 */
export function NetworkCanvas({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let nodes: Node[] = [];
    let links: Link[] = [];
    let packets: Packet[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    let last = performance.now();
    let dark = false;
    const pointer = { x: -9999, y: -9999 };

    // The same layout every visit: a small seeded generator instead of Math.random.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    const build = () => {
      const scale = 1;
      dark = getComputedStyle(document.documentElement).colorScheme.includes("dark");
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      seed = 7;
      const gap = width < 700 ? 100 : 150;
      nodes = [];
      for (let y = gap / 2; y < height; y += gap) {
        for (let x = gap / 2; x < width; x += gap) {
          if (random() < 0.3) continue;
          const node = { x: x + (random() - 0.5) * gap * 0.7, y: y + (random() - 0.5) * gap * 0.7, pulse: 0, size: random() < 0.22 ? 3.4 : 2.2, fade: 1 };
          // The drawing fades out towards its edges. Each router carries its own fade, so the
          // browser doesn't have to mask the whole canvas again on every frame.
          const away = Math.hypot((node.x - width / 2) / (width * 0.5), (node.y - height * 0.42) / (height * 0.55));
          node.fade = Math.max(0, Math.min(1, (1 - away) * 2.2));
          if (node.fade > 0.03) nodes.push(node);
        }
      }
      links = [];
      nodes.forEach((node, a) => {
        nodes
          .map((other, b) => ({ b, d: Math.hypot(other.x - node.x, other.y - node.y) }))
          .filter(({ b, d }) => b > a && d < gap * 1.45)
          .sort((one, two) => one.d - two.d)
          .slice(0, 2)
          .forEach(({ b }) => links.push({ a, b }));
      });
      packets = links.length
        ? Array.from({ length: Math.max(6, Math.round(links.length / 4)) }, () => ({ link: Math.floor(random() * links.length), t: random(), speed: 0.25 + random() * 0.4, back: random() < 0.5 }))
        : [];
    };

    const draw = (now: number) => {
      frame = 0;
      // Every other screen refresh is plenty for slow-moving dots.
      if (now - last < 30) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const ink = dark ? "110, 231, 183" : "5, 150, 105";
      const sky = dark ? "125, 211, 252" : "2, 132, 199";
      ctx.clearRect(0, 0, width, height);

      for (const { a, b } of links) {
        const from = nodes[a];
        const to = nodes[b];
        const near = Math.max(0, 1 - Math.hypot((from.x + to.x) / 2 - pointer.x, (from.y + to.y) / 2 - pointer.y) / 220);
        ctx.strokeStyle = `rgba(${ink}, ${((dark ? 0.1 : 0.16) + near * 0.5) * Math.min(from.fade, to.fade)})`;
        ctx.lineWidth = 1 + near;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }

      for (const packet of packets) {
        packet.t += packet.speed * dt;
        if (packet.t >= 1) {
          // Arrived: the router flashes, and the packet leaves on another of its links.
          const { a, b } = links[packet.link];
          const at = packet.back ? a : b;
          nodes[at].pulse = 1;
          const next = links.map((link, index) => ({ link, index })).filter(({ link, index }) => index !== packet.link && (link.a === at || link.b === at));
          if (next.length) {
            const pick = next[Math.floor(random() * next.length)];
            packet.link = pick.index;
            packet.back = pick.link.b === at;
          } else {
            packet.back = !packet.back;
          }
          packet.t = 0;
        }
        const { a, b } = links[packet.link];
        const from = packet.back ? nodes[b] : nodes[a];
        const to = packet.back ? nodes[a] : nodes[b];
        const x = from.x + (to.x - from.x) * packet.t;
        const y = from.y + (to.y - from.y) * packet.t;
        const fade = Math.min(from.fade, to.fade);
        ctx.strokeStyle = `rgba(${sky}, ${0.45 * fade})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - (to.x - from.x) * Math.min(packet.t, 0.18), y - (to.y - from.y) * Math.min(packet.t, 0.18));
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = `rgba(${sky}, ${fade})`;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const node of nodes) {
        node.pulse = Math.max(0, node.pulse - dt * 1.6);
        const near = Math.max(0, 1 - Math.hypot(node.x - pointer.x, node.y - pointer.y) / 200);
        const glow = Math.max(node.pulse, near);
        if (glow > 0.02) {
          ctx.fillStyle = `rgba(${ink}, ${glow * 0.22 * node.fade})`;
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.size + 10 * glow + 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(${ink}, ${((dark ? 0.45 : 0.55) + glow * 0.55) * node.fade})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!still && visible && !document.hidden) frame = requestAnimationFrame(draw);
    };

    const start = () => {
      if (frame) return;
      last = performance.now() - 40;
      frame = requestAnimationFrame(draw);
    };
    const onResize = () => {
      build();
      start();
    };
    const onPointer = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });

    // The theme can change while the page is open.
    const theme = new MutationObserver(() => {
      dark = getComputedStyle(document.documentElement).colorScheme.includes("dark");
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    build();
    start();
    seen.observe(canvas);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", start);
    return () => {
      seen.disconnect();
      theme.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", start);
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}
