import React, { useEffect, useMemo, useRef, useState } from "react";

import { drawFog, drawInteractable, drawTile, drawToken } from "./canvasRenderer";
import { useCamera } from "./useCamera";

function buildCellMap(cells) {
  return new Map((cells || []).map((cell) => [cell.key, cell]));
}

export function DungeonCanvas({
  mapState,
  focusCell,
  onSelectCell,
  combatActive,
  canMoveCombatant,
  onMoveCombatantToCell,
}) {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const tileSize = 48;
  const cellMap = useMemo(() => buildCellMap(mapState?.cells || []), [mapState?.cells]);
  const { camera, visibleBounds } = useCamera({
    width: mapState?.width || 0,
    height: mapState?.height || 0,
    focusCell,
    tileSize,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
  });

  useEffect(() => {
    function syncViewport() {
      if (!wrapperRef.current) {
        return;
      }
      setViewport({
        width: wrapperRef.current.clientWidth,
        height: wrapperRef.current.clientHeight,
      });
    }
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#140e0b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = visibleBounds.startY; y <= visibleBounds.endY; y += 1) {
      for (let x = visibleBounds.startX; x <= visibleBounds.endX; x += 1) {
        const cell = cellMap.get(`${x}:${y}`);
        if (!cell) {
          continue;
        }
        const screenX = x * tileSize - camera.x;
        const screenY = y * tileSize - camera.y;
        drawTile(ctx, cell, screenX, screenY, tileSize);
        drawInteractable(ctx, cell, screenX, screenY, tileSize);
        drawToken(ctx, cell, screenX, screenY, tileSize);
        drawFog(ctx, cell, screenX, screenY, tileSize);
      }
    }
  }, [camera.x, camera.y, cellMap, tileSize, viewport.height, viewport.width, visibleBounds.endX, visibleBounds.endY, visibleBounds.startX, visibleBounds.startY]);

  function handleClick(event) {
    if (!onSelectCell) {
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left + camera.x) / tileSize);
    const y = Math.floor((event.clientY - rect.top + camera.y) / tileSize);
    const cell = cellMap.get(`${x}:${y}`);
    if (!cell) {
      return;
    }
    onSelectCell({
      x: cell.x,
      y: cell.y,
      combatant: cell.combatant,
      interactable: cell.interactable,
      door: cell.door,
      terrain: cell.templateCell,
    });
    if (
      combatActive &&
      canMoveCombatant &&
      !cell.combatant &&
      !cell.templateCell?.blocked &&
      !cell.isHidden
    ) {
      void onMoveCombatantToCell?.(cell.x, cell.y);
    }
  }

  return (
    <div ref={wrapperRef} className="dungeon-canvas-shell">
      <canvas
        ref={canvasRef}
        className="dungeon-canvas"
        onClick={handleClick}
      />
    </div>
  );
}
