import type { FruitEntity, FruitHalf, GameBounds } from './types';

/** Integrate position, rotation, and bomb fuse phase of any active entity. */
export function stepFruit(
  fruit: FruitEntity,
  dt: number,
  bounds: GameBounds,
  gravityScale = 1
): { missed: boolean } {
  const g = bounds.gravity * gravityScale;
  fruit.vy += g * dt;
  fruit.x += fruit.vx * dt;
  fruit.y += fruit.vy * dt;
  fruit.rotation += fruit.angularVelocity * dt;
  if (fruit.entityType === 'bomb' || fruit.entityType === 'powerup') {
    fruit.fusePhase += dt;
  }

  // Consider active inside the playfield once it rises past the bottom edge.
  if (!fruit.enteredPlayfield && fruit.y < bounds.height - fruit.radius * 0.2) {
    fruit.enteredPlayfield = true;
  }

  const pastBottom = fruit.y - fruit.radius > bounds.height + 18;
  const fallingDown = fruit.vy > 0;
  // Only unsliced FRESH fruits cost a life when missed. Bombs and rotten fruits never penalize misses.
  const missed =
    fruit.entityType === 'fruit' &&
    !fruit.sliced &&
    fruit.enteredPlayfield &&
    fallingDown &&
    pastBottom;

  return { missed };
}

/** True when a non-fruit entity (bomb or rotten) has left the playfield and can be removed. */
export function isEntityOffscreen(entity: FruitEntity, bounds: GameBounds): boolean {
  const pastBottom = entity.y - entity.radius > bounds.height + 40;
  const fallingDown = entity.vy > 0;
  const farSide =
    entity.x + entity.radius < -140 || entity.x - entity.radius > bounds.width + 140;
  return (entity.enteredPlayfield && fallingDown && pastBottom) || farSide;
}

/** Integrate position and rotation of an independent sliced fruit half. */
export function stepFruitHalf(
  half: FruitHalf,
  dt: number,
  bounds: GameBounds
): { expired: boolean } {
  half.age += dt;
  const g = bounds.gravity * 1.06;
  half.vy += g * dt;
  half.x += half.vx * dt;
  half.y += half.vy * dt;
  half.rotation += half.angularVelocity * dt;

  const offBottom = half.y - half.radius > bounds.height + 80;
  const offSide =
    half.x + half.radius < -120 || half.x - half.radius > bounds.width + 120;
  return { expired: offBottom || offSide || half.age > 5 };
}
