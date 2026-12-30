import { computeCutAngle, segmentCircleHitInfo } from './geometry';
import { CRITICAL_SLICE_CONFIG, type FruitEntity } from './types';

export interface SliceHit {
  fruit: FruitEntity;
  cutAngle: number;
  hitX: number;
  hitY: number;
  /** Parametric ordering [0..1] along the swipe segment. */
  t: number;
  /** Perpendicular distance from swipe segment to the object's center. */
  distanceToCenter: number;
  /** distanceToCenter / fruit.radius for scale-invariant precision detection. */
  normalizedCenterDist: number;
  /** True when a fresh fruit cut passes cleanly within the critical threshold. */
  isCritical: boolean;
}

/**
 * Find all active, unsliced/unexploded entities crossed by swipe segment AB.
 * Sorted by parametric position `t` so multi-object swipes resolve in swipe order.
 */
export function detectSwipeHits(
  fruits: FruitEntity[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  hitPadding = 6,
  criticalThresholdRatio = CRITICAL_SLICE_CONFIG.centerThresholdRatio
): SliceHit[] {
  const dx = bx - ax;
  const dy = by - ay;
  const segLenSq = dx * dx + dy * dy;
  // Ignore tiny stationary jitter so resting a finger does not slice accidentally.
  if (segLenSq < 9) {
    return [];
  }

  const cutAngle = computeCutAngle(ax, ay, bx, by);
  const hits: SliceHit[] = [];

  for (let i = 0; i < fruits.length; i++) {
    const fruit = fruits[i];
    if (fruit.sliced || fruit.exploded) {
      continue;
    }

    // Bombs use a slightly tighter, fairer hitbox so near-misses feel generous;
    // power-ups get a modest generous pad so fast swipes feel crisp and rewarding.
    const pad =
      fruit.entityType === 'bomb'
        ? -Math.min(4, fruit.radius * 0.12)
        : fruit.entityType === 'powerup'
          ? hitPadding + 4
          : hitPadding;
    const effectiveRadius = Math.max(8, fruit.radius + pad);
    const info = segmentCircleHitInfo(
      ax,
      ay,
      bx,
      by,
      fruit.x,
      fruit.y,
      effectiveRadius
    );

    if (info.hit) {
      const normalizedCenterDist =
        fruit.radius > 0 ? info.distance / fruit.radius : 1;
      const isCritical =
        fruit.entityType === 'fruit' &&
        !fruit.criticalAwarded &&
        normalizedCenterDist <= criticalThresholdRatio;

      hits.push({
        fruit,
        cutAngle,
        hitX: info.closestX,
        hitY: info.closestY,
        t: info.t,
        distanceToCenter: info.distance,
        normalizedCenterDist,
        isCritical,
      });
    }
  }

  if (hits.length > 1) {
    hits.sort((a, b) => a.t - b.t);
  }

  return hits;
}
