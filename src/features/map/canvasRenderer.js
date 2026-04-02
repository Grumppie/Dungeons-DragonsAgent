function fillRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
  ctx.fill();
}

function getTilePalette(cell) {
  if (cell.isHidden) {
    return "#080604";
  }
  if (cell.terrainClass === "blocked") {
    return cell.isRevealed ? "#3b332f" : "#50453f";
  }
  if (cell.terrainClass === "doorway" || cell.terrainClass === "doorway-open") {
    return cell.templateCell?.doorState === "open" ? "#8f6f42" : "#6f5233";
  }
  if (cell.terrainClass === "road" || cell.terrainClass === "stone") {
    return cell.isRevealed ? "#6f675c" : "#857969";
  }
  if (cell.terrainClass === "grass") {
    return cell.isRevealed ? "#4f6550" : "#62785d";
  }
  return cell.isRevealed ? "#5c5348" : "#746655";
}

export function drawTile(ctx, cell, screenX, screenY, tileSize) {
  ctx.fillStyle = getTilePalette(cell);
  fillRoundedRect(ctx, screenX + 1, screenY + 1, tileSize - 2, tileSize - 2, 8);

  if (cell.isChanged) {
    ctx.strokeStyle = "rgba(244, 211, 94, 0.72)";
    ctx.lineWidth = 2;
    ctx.strokeRect(screenX + 4, screenY + 4, tileSize - 8, tileSize - 8);
  }

  if (cell.isSelected || cell.isTargeted) {
    ctx.strokeStyle = cell.isTargeted ? "rgba(214, 82, 82, 0.9)" : "rgba(116, 196, 255, 0.92)";
    ctx.lineWidth = 3;
    ctx.strokeRect(screenX + 3, screenY + 3, tileSize - 6, tileSize - 6);
  }

  if (cell.isPreviewAffected) {
    ctx.fillStyle = "rgba(209, 87, 87, 0.24)";
    fillRoundedRect(ctx, screenX + 3, screenY + 3, tileSize - 6, tileSize - 6, 7);
  }
}

export function drawFog(ctx, cell, screenX, screenY, tileSize) {
  if (cell.isHidden) {
    ctx.fillStyle = "rgba(6, 4, 3, 0.96)";
    fillRoundedRect(ctx, screenX, screenY, tileSize, tileSize, 8);
    return;
  }
  if (cell.isRevealed) {
    ctx.fillStyle = "rgba(9, 8, 7, 0.42)";
    fillRoundedRect(ctx, screenX, screenY, tileSize, tileSize, 8);
  }
}

export function drawInteractable(ctx, cell, screenX, screenY, tileSize) {
  if (!cell.interactable || cell.isHidden) {
    return;
  }
  ctx.fillStyle = "rgba(251, 225, 161, 0.95)";
  ctx.beginPath();
  ctx.arc(screenX + tileSize * 0.5, screenY + tileSize * 0.28, tileSize * 0.1, 0, Math.PI * 2);
  ctx.fill();
}

export function drawToken(ctx, cell, screenX, screenY, tileSize) {
  if (cell.isHidden) {
    return;
  }
  const token = cell.combatant || cell.participant;
  if (!token) {
    return;
  }

  const isCombatant = Boolean(cell.combatant);
  ctx.fillStyle = isCombatant
    ? cell.combatant.side === "enemy"
      ? "#7d2f27"
      : "#f0d9a2"
    : cell.participant.isCurrentPlayer
      ? "#7dc0ff"
      : "#c9b48b";

  ctx.beginPath();
  ctx.arc(screenX + tileSize * 0.5, screenY + tileSize * 0.52, tileSize * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isCombatant ? (cell.combatant.side === "enemy" ? "#fff0ea" : "#2f1f18") : "#1c120c";
  ctx.font = `600 ${Math.max(10, tileSize * 0.2)}px "DM Sans Variable", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(
    (cell.participantLabel || cell.combatant?.displayName || cell.combatant?.name || "?")
      .slice(0, 2)
      .toUpperCase(),
    screenX + tileSize * 0.5,
    screenY + tileSize * 0.58,
  );
}
