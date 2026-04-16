export type Point = { x: number; y: number };
export type ShapeType = 'entity' | 'attribute' | 'relationship';

export interface ShapeBox {
  x: number;
  y: number;
  width: number;
  height: number;
  type: ShapeType;
}

export function getCenter(box: ShapeBox): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function getBoundaryIntersection(from: ShapeBox, to: ShapeBox): Point {
  const fromCenter = getCenter(from);
  const toCenter = getCenter(to);

  switch (from.type) {
    case 'entity':
      return getRectIntersection(from, toCenter);
    case 'attribute':
      return getEllipseIntersection(from, toCenter);
    case 'relationship':
      return getDiamondIntersection(from, toCenter);
    default:
      return fromCenter;
  }
}

export function getRectIntersection(box: ShapeBox, toward: Point): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;

  if (dx === 0 && dy === 0) return { x: cx, y: cy };

  const halfW = box.width / 2;
  const halfH = box.height / 2;
  const scale = 1 / Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH);

  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

export function getEllipseIntersection(box: ShapeBox, toward: Point): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rx = box.width / 2;
  const ry = box.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;

  if (dx === 0 && dy === 0) return { x: cx, y: cy };

  const scale = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

export function getDiamondIntersection(box: ShapeBox, toward: Point): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;

  if (dx === 0 && dy === 0) return { x: cx, y: cy };

  const halfW = box.width / 2;
  const halfH = box.height / 2;
  const denom = Math.abs(dx) / halfW + Math.abs(dy) / halfH;
  const scale = 1 / denom;

  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

export function getLabelPoint(a: Point, b: Point, t = 0.5): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}
