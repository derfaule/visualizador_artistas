"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Home from "@/app/page";
import Spotlight from "./Spotlight";
import Eras from "./Eras";
import "./picker.css";

const VARIANTS = [
  { name: "Archive", Component: Home },
  { name: "Spotlight", Component: Spotlight },
  { name: "Eras", Component: Eras },
];

export default function Prototypes() {
  const [current, setCurrent] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const highlight = useRef<HTMLSpanElement>(null);

  const setActive = useCallback((i: number) => {
    setCurrent(i);
    const url = new URL(location.href);
    url.searchParams.set("v", String(i + 1));
    history.replaceState(null, "", url);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const n = Number(new URLSearchParams(location.search).get("v"));
      setCurrent(n >= 1 && n <= VARIANTS.length ? n - 1 : 0);
      requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    const move = () => {
      const el = current === null ? null : items.current[current];
      if (!el || !highlight.current) return;
      highlight.current.style.width = `${el.offsetWidth}px`;
      highlight.current.style.transform = `translateX(${el.offsetLeft}px)`;
    };
    move();
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey || current === null) return;
      const num = parseInt(e.key, 10);
      const count = VARIANTS.length;
      if (num >= 1 && num <= count) setActive(num - 1);
      else if (e.key === "ArrowRight") setActive((current + 1) % count);
      else if (e.key === "ArrowLeft") setActive((current - 1 + count) % count);
      else if (e.key === "r" || e.key === "R") setRun((r) => r + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, setActive]);

  const Variant = current === null ? null : VARIANTS[current].Component;

  return (
    <>
      {Variant && <Variant key={`${current}-${run}`} />}
      <nav className="proto-picker" aria-label="Prototype variants" data-ready={ready ? "" : undefined}>
        <span ref={highlight} className="proto-picker-highlight" aria-hidden="true" />
        {VARIANTS.map(({ name }, i) => (
          <button
            key={name}
            ref={(el) => { items.current[i] = el; }}
            className="proto-picker-item"
            data-active={current === i ? "" : undefined}
            aria-current={current === i ? "true" : undefined}
            onClick={() => setActive(i)}
          >
            {name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={() => setRun((r) => r + 1)}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
