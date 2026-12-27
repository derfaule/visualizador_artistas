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

  if (!hasPatch) return null;

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      <iframe
        ref={frameRef}
        src={PATCH_URL}
        title="Background animation"
        tabIndex={-1}
        onLoad={() => setLoaded(true)}
        className="h-full w-full border-0"
      />
    </div>
  );
}
