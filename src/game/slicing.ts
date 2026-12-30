import type { FruitEntity, FruitHalf } from './types';

/**
 * Split a sliced fruit (fresh or rotten) into two independent halves aligned along `cutAngle`.
 */
export function splitFruitIntoHalves(
  fruit: FruitEntity,
  cutAngle: number,
  nextId: () => number,
  scale = 1
): [FruitHalf, FruitHalf] {
  const nx = -Math.sin(cutAngle);
  const ny = Math.cos(cutAngle);

  const sepSpeed = 145 * scale;
  const upwardPop = -110 * scale;
  const initialOffset = Math.max(3, fruit.radius * 0.14);
  const localCutAngle = cutAngle - fruit.rotation;
  const rotten = fruit.entityType === 'rotten';

  const leftHalf: FruitHalf = {
    id: nextId(),
    kind: fruit.kind,
    rotten,
    side: 'left',
    x: fruit.x - nx * initialOffset,
    y: fruit.y - ny * initialOffset,
    vx: fruit.vx * 0.65 - nx * sepSpeed,
    vy: Math.min(fruit.vy * 0.55, 60) + upwardPop - Math.abs(ny) * 40 * scale,
    radius: fruit.radius,
    rotation: fruit.rotation,
    angularVelocity: -3.2 - Math.abs(fruit.angularVelocity) * 0.6,
    cutAngle: localCutAngle,
    age: 0,
  };

  const rightHalf: FruitHalf = {
    id: nextId(),
    kind: fruit.kind,
    rotten,
    side: 'right',
    x: fruit.x + nx * initialOffset,
    y: fruit.y + ny * initialOffset,
    vx: fruit.vx * 0.65 + nx * sepSpeed,
    vy: Math.min(fruit.vy * 0.55, 60) + upwardPop + (ny > 0 ? 15 * scale : -15 * scale),
    radius: fruit.radius,
    rotation: fruit.rotation,
    angularVelocity: 3.2 + Math.abs(fruit.angularVelocity) * 0.6,
    cutAngle: localCutAngle,
    age: 0,
  };

  return [leftHalf, rightHalf];
}
