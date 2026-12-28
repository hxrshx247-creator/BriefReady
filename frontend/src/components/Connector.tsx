import { useLayoutEffect, useRef, type RefObject } from "react";

/** Draws the link between a selected point and the client's words, in the gutter between chat and brief.
 *  It keeps to the gutter, so it never crosses text. Laptop widths only. */
export function Connector({ split, activeId, version }: { split: RefObject<HTMLDivElement | null>; activeId: string | null; version: unknown }) {
  const svg = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const root = split.current;
    const el = svg.current;
    if (!root || !el || !activeId) return;
    let frame = 0;

    const draw = () => {
      const box = el.getBoundingClientRect();
      const row = root.querySelector('.item[data-active="true"]')?.getBoundingClientRect();
      const pane = root.querySelector(".messages")?.getBoundingClientRect();
      const messages = [...root.querySelectorAll('.message[data-on="true"]')].map((m) => m.getBoundingClientRect());
      const line = el.querySelector("path")!;
      const dots = el.querySelector("g")!;
      if (!box.width || !row || !pane || !messages.length) return line.setAttribute("d", "");
      const middle = Math.round(box.width / 2) - 0.5;
      const to = Math.round(row.top + 24 - box.top) + 0.5;
      const from = messages.map((m) => ({
        y: Math.round(Math.min(Math.max(m.top + m.height / 2, pane.top + 2), pane.bottom - 2) - box.top) + 0.5,
        seen: m.bottom > pane.top && m.top < pane.bottom,
      }));
      line.setAttribute("d", from.map(({ y }) => `M0 ${y}H${middle}V${to}`).join("") + `H${box.width}`);
      dots.replaceChildren(
        ...[...from.filter((f) => f.seen).map((f) => [0, f.y]), [box.width - 8, to]].map(([x, y]) => {
          const dot = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          for (const [k, v] of Object.entries({ x, y: y - 4, width: 8, height: 8 })) dot.setAttribute(k, String(v));
          return dot;
        }),
      );
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };

    draw();
    const size = new ResizeObserver(later);
    size.observe(root);
    window.addEventListener("scroll", later, { capture: true, passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener("scroll", later, { capture: true });
      window.removeEventListener("resize", later);
    };
  }, [split, activeId, version]);

  return (
    <svg ref={svg} className="connector" key={activeId} aria-hidden="true">
      <path fill="none" />
      <g />
    </svg>
  );
}
