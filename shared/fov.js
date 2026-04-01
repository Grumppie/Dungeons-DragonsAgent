function transformOctant(row, column, octant) {
  switch (octant) {
    case 0:
      return { x: column, y: -row };
    case 1:
      return { x: row, y: -column };
    case 2:
      return { x: row, y: column };
    case 3:
      return { x: column, y: row };
    case 4:
      return { x: -column, y: row };
    case 5:
      return { x: -row, y: column };
    case 6:
      return { x: -row, y: -column };
    case 7:
      return { x: -column, y: -row };
    default:
      return { x: 0, y: 0 };
  }
}

function castLight(visible, originX, originY, radius, isOpaque, row, startSlope, endSlope, octant) {
  if (startSlope < endSlope) {
    return;
  }

  let nextStartSlope = startSlope;
  let blocked = false;

  for (let distance = row; distance <= radius; distance += 1) {
    for (let column = distance; column >= 0; column -= 1) {
      const leftSlope = (column + 0.5) / (distance - 0.5);
      const rightSlope = (column - 0.5) / (distance + 0.5);

      if (rightSlope > nextStartSlope) {
        continue;
      }
      if (leftSlope < endSlope) {
        break;
      }

      const offset = transformOctant(distance, column, octant);
      const x = originX + offset.x;
      const y = originY + offset.y;
      const distanceSquared = offset.x * offset.x + offset.y * offset.y;

      if (distanceSquared <= radius * radius) {
        visible.add(`${x}:${y}`);
      }

      const opaque = isOpaque(x, y);
      if (blocked) {
        if (opaque) {
          nextStartSlope = rightSlope;
          continue;
        }
        blocked = false;
        nextStartSlope = rightSlope;
      } else if (opaque && distance < radius) {
        blocked = true;
        castLight(visible, originX, originY, radius, isOpaque, distance + 1, nextStartSlope, leftSlope, octant);
        nextStartSlope = rightSlope;
      }
    }

    if (blocked) {
      break;
    }
  }
}

export function computeFOV(originX, originY, radius, isOpaque) {
  const visible = new Set([`${originX}:${originY}`]);
  for (let octant = 0; octant < 8; octant += 1) {
    castLight(visible, originX, originY, radius, isOpaque, 1, 1.0, 0.0, octant);
  }
  return visible;
}
