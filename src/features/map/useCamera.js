import { useEffect, useMemo, useRef, useState } from "react";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function useCamera({
  width,
  height,
  focusCell,
  tileSize = 48,
  viewportWidth,
  viewportHeight,
}) {
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const frameRef = useRef(null);

  useEffect(() => {
    if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) {
      return undefined;
    }

    const maxX = Math.max(0, width * tileSize - viewportWidth);
    const maxY = Math.max(0, height * tileSize - viewportHeight);
    const targetX = clamp(
      (focusCell?.x ?? 0) * tileSize - viewportWidth / 2 + tileSize / 2,
      0,
      maxX,
    );
    const targetY = clamp(
      (focusCell?.y ?? 0) * tileSize - viewportHeight / 2 + tileSize / 2,
      0,
      maxY,
    );

    function animate() {
      setCamera((current) => {
        const next = {
          x: current.x + (targetX - current.x) * 0.18,
          y: current.y + (targetY - current.y) * 0.18,
        };
        if (Math.abs(next.x - targetX) < 0.5 && Math.abs(next.y - targetY) < 0.5) {
          return { x: targetX, y: targetY };
        }
        frameRef.current = requestAnimationFrame(animate);
        return next;
      });
    }

    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameRef.current);
  }, [focusCell?.x, focusCell?.y, height, tileSize, viewportHeight, viewportWidth, width]);

  const visibleBounds = useMemo(() => {
    const startX = Math.max(0, Math.floor(camera.x / tileSize) - 1);
    const startY = Math.max(0, Math.floor(camera.y / tileSize) - 1);
    const endX = Math.min(width - 1, Math.ceil((camera.x + viewportWidth) / tileSize) + 1);
    const endY = Math.min(height - 1, Math.ceil((camera.y + viewportHeight) / tileSize) + 1);
    return { startX, startY, endX, endY };
  }, [camera.x, camera.y, height, tileSize, viewportHeight, viewportWidth, width]);

  return {
    camera,
    visibleBounds,
  };
}
