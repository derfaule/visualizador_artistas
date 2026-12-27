"use client";

import { useEffect, useRef, useState } from "react";

/** A patch exported from cables.gl, unzipped into public/cables/. */
const PATCH_URL = "/cables/index.html";

interface Props {
  /** Sent to the patch as the `bandHue` variable, from 0 to 1. */
  hue: number;
  /** Sent to the patch as the `energy` variable: 1 when something is selected, else 0. */
  energy: number;
}

type CablesWindow = Window & {
  CABLES?: { patch?: { setVariable: (name: string, value: number) => void } };
};

export default function CablesBackground({ hue, energy }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [hasPatch, setHasPatch] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch(PATCH_URL, { method: "HEAD" })
      .then((res) => setHasPatch(res.ok))
      .catch(() => setHasPatch(false));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    // The patch starts some time after the frame loads, so retry for a few seconds.
    let tries = 0;
    const send = () => {
      const patch = (frameRef.current?.contentWindow as CablesWindow | null)?.CABLES?.patch;
      if (patch) {
        patch.setVariable("bandHue", hue);
        patch.setVariable("energy", energy);
      }
      if (patch || ++tries > 40) clearInterval(timer);
    };
    const timer = setInterval(send, 250);
    send();
    return () => clearInterval(timer);
  }, [loaded, hue, energy]);

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      {hasPatch ? (
        <iframe
          ref={frameRef}
          src={PATCH_URL}
          title="Background animation"
          tabIndex={-1}
          onLoad={() => setLoaded(true)}
          className="h-full w-full border-0"
        />
      ) : (
        // Placeholder until a patch is added.
        <div
          className="h-full w-full transition-[background] duration-1000"
          style={{
            background: `radial-gradient(ellipse at 25% 20%, hsl(${hue * 360} 70% 45% / ${0.2 + energy * 0.1}), transparent 55%),
              radial-gradient(ellipse at 80% 85%, hsl(${hue * 360 + 310} 65% 40% / 0.18), transparent 60%)`,
          }}
        />
      )}
    </div>
  );
}
