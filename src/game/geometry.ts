import type { GameBounds } from './types';

export interface Point2D {
  x: number;
  y: number;
}

export interface SegmentCircleHitInfo {
  hit: boolean;
  distSq: number;
  distance: number;
  /** Parametric position [0..1] along segment AB where closest approach occurs. */
  t: number;
  closestX: number;
  closestY: number;
}

/** Clamp frame delta so background tab switches never tunnel objects. */
export function clampDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) {
    return 0;
  }
  return Math.min(rawDt, maxDt);
}

/** Compute uniform fruit scale & gravity from live portrait board bounds. */
export function computeBounds(width: number, height: number, dpr: number): GameBounds {
  const safeW = Math.max(240, width);
  const safeH = Math.max(360, height);
  const safeDpr = Math.min(Math.max(1, dpr || 1), 2);
  const scale = Math.max(0.76, Math.min(safeW / 410, 1.24));
  const gravity = safeH * 1.38;
  return {
    width: safeW,
    height: safeH,
    dpr: safeDpr,
    scale,
    gravity,
  };
}

/** Compute closest approach info between point P and line segment AB. */
export function segmentCircleHitInfo(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
  radius: number
): SegmentCircleHitInfo {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;

  let t = 0;
  if (lenSq > 1e-6) {
    t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }

  const closestX = ax + abx * t;
  const closestY = ay + aby * t;
  const dx = px - closestX;
  const dy = py - closestY;
  const distSq = dx * dx + dy * dy;

  return {
    hit: distSq <= radius * radius,
    distSq,
    distance: Math.sqrt(distSq),
    t,
    closestX,
    closestY,
  };
}

/** Distance squared between a point and the closest point on segment AB. */
export function pointToSegmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  return segmentCircleHitInfo(ax, ay, bx, by, px, py, 0).distSq;
}

/** True when line segment AB intersects or touches circle (cx, cy, radius). */
export function segmentCircleIntersects(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  radius: number
): boolean {
  return segmentCircleHitInfo(ax, ay, bx, by, cx, cy, radius).hit;
}

/** Angle in radians of swipe direction A -> B. */
export function computeCutAngle(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx * dx + dy * dy < 1e-4) {
    return 0;
  }
  return Math.atan2(dy, dx);
}

/** Normalize client coordinates into canvas-local CSS pixel coordinates. */
export function clientToCanvas(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number }
): Point2D {
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}
