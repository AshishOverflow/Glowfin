// What a copy button shows: "copied" or "failed" for a moment after it is pressed.

import { useRef, useState } from "react";

import { copyText } from "../lib/utils";

export function useCopy() {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number>();

  /** Copy text, or text that is still being fetched. */
  async function copy(text: string | Promise<string>) {
    const focused = document.activeElement;
    let ok = false;
    try {
      ok = await copyText(await text, focused);
    } catch {
      // The text couldn't be fetched, so nothing was copied.
    }
    window.clearTimeout(timer.current);
    setStatus(ok ? "copied" : "failed");
    // A failure stays longer: it is a sentence to read, not a tick.
    timer.current = window.setTimeout(
      () => setStatus("idle"),
      ok ? 1600 : 5000,
    );
  }

  return { copied: status === "copied", failed: status === "failed", copy };
}
