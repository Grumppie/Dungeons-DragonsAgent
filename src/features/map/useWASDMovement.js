import { useEffect, useRef } from "react";

const KEY_TO_DIRECTION = {
  w: "up",
  ArrowUp: "up",
  s: "down",
  ArrowDown: "down",
  a: "left",
  ArrowLeft: "left",
  d: "right",
  ArrowRight: "right",
};

export function useWASDMovement({
  enabled,
  busy,
  onMove,
  onInteract,
}) {
  const lastMoveAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    async function handleKeyDown(event) {
      if (event.repeat) {
        return;
      }
      if (event.key === "e" || event.key === "E") {
        event.preventDefault();
        await onInteract?.();
        return;
      }
      const direction = KEY_TO_DIRECTION[event.key];
      if (!direction || busy) {
        return;
      }
      const now = Date.now();
      if (now - lastMoveAtRef.current < 120) {
        return;
      }
      lastMoveAtRef.current = now;
      event.preventDefault();
      await onMove?.(direction);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, enabled, onInteract, onMove]);
}
