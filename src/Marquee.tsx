import { useEffect, useRef } from "react";

const DRAG_START = 4;

/**
 * Optional desktop-style selection box. Everything runs outside React: the rectangle and the
 * highlighted cards are updated straight on the DOM, once per frame, so dragging never re-renders.
 */
export function Marquee() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null;
    let dragging = false;
    let rects: { node: Element; r: DOMRect }[] = [];
    let frame = 0;
    let last = { x: 0, y: 0 };

    const clear = () => document.querySelectorAll(".card.is-picked").forEach((n) => n.classList.remove("is-picked"));

    const draw = () => {
      frame = 0;
      if (!start) return;
      const x = Math.min(start.x, last.x);
      const y = Math.min(start.y, last.y);
      const w = Math.abs(last.x - start.x);
      const h = Math.abs(last.y - start.y);
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      for (const { node, r } of rects) {
        const hit = r.left < x + w && r.right > x && r.top < y + h && r.bottom > y;
        node.classList.toggle("is-picked", hit);
      }
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as Element).closest("button, input, a, .card, .popover, .scrim, label, [data-pop-root], .settings-body")) return;
      clear();
      start = { x: e.clientX, y: e.clientY };
      last = start;
      dragging = false;
    };

    const onMove = (e: PointerEvent) => {
      if (!start) return;
      last = { x: e.clientX, y: e.clientY };
      if (!dragging) {
        if (Math.hypot(last.x - start.x, last.y - start.y) < DRAG_START) return;
        dragging = true;
        // Card positions are measured once per drag, not once per move.
        rects = [...document.querySelectorAll(".card")].map((node) => ({ node, r: node.getBoundingClientRect() }));
        el.style.display = "block";
      }
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const end = () => {
      start = null;
      dragging = false;
      rects = [];
      el.style.display = "none";
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && clear();

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", end);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
      window.removeEventListener("keydown", onKey);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, []);

  return <div ref={box} className="marquee" aria-hidden="true" />;
}
