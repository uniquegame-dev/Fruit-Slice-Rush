import type { DifficultyParams } from './difficulty';
import {
  BOMB_BASE_RADIUS,
  FRUIT_CATALOG,
  FRUIT_KINDS,
  type EntityType,
  type FruitEntity,
  type FruitKind,
  type GameBounds,
  type SpawnPattern,
} from './types';

/** Pick a fruit type with weighted random selection. */
export function pickRandomFruitKind(rng: () => number = Math.random): FruitKind {
  let totalWeight = 0;
  for (let i = 0; i < FRUIT_KINDS.length; i++) {
    totalWeight += FRUIT_CATALOG[FRUIT_KINDS[i]].weight;
  }
  let roll = rng() * totalWeight;
  for (let i = 0; i < FRUIT_KINDS.length; i++) {
    const kind = FRUIT_KINDS[i];
    roll -= FRUIT_CATALOG[kind].weight;
    if (roll <= 0) {
      return kind;
    }
  }
  return FRUIT_KINDS[0];
}

function buildEntity(
  id: number,
  entityType: EntityType,
  kind: FruitKind,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  elapsedSeconds: number,
  rng: () => number
): FruitEntity {
  const spinDir = rng() < 0.5 ? -1 : 1;
  const spinRange = entityType === 'bomb' ? 1.1 : 2.3;
  return {
    id,
    entityType,
    kind,
    x,
    y,
    vx,
    vy,
    radius,
    rotation: rng() * Math.PI * 2,
    angularVelocity: spinDir * (0.9 + rng() * spinRange),
    sliced: false,
    exploded: false,
    criticalAwarded: false,
    enteredPlayfield: false,
    spawnTime: elapsedSeconds,
    fusePhase: rng() * Math.PI * 2,
  };
}

function computeSafeLaunchVelocity(
  spawnX: number,
  spawnY: number,
  desiredApexX: number,
  peakFraction: number,
  bounds: GameBounds,
  gravityScale: number,
  radius: number,
  horizontalScale: number
): { vx: number; vy: number } {
  const clampedPeak = Math.max(0.56, Math.min(0.84, peakFraction));
  const peakDist = bounds.height * clampedPeak + Math.max(0, spawnY - bounds.height);
  const effectiveGravity = bounds.gravity * gravityScale;
  const vy = -Math.sqrt(2 * effectiveGravity * peakDist);
  const timeToPeak = -vy / effectiveGravity;

  const clampedApexX = Math.max(
    radius + 26,
    Math.min(bounds.width - radius - 26, desiredApexX)
  );
  const rawVx = (clampedApexX - spawnX) / Math.max(0.45, timeToPeak);
  const maxVx = bounds.width * 0.42 * horizontalScale;
  const vx = Math.max(-maxVx, Math.min(maxVx, rawVx));

  return { vx, vy };
}

function isPositionClear(
  candidateX: number,
  candidateRadius: number,
  placed: FruitEntity[],
  minExtraGap: number
): boolean {
  for (let i = 0; i < placed.length; i++) {
    const other = placed[i];
    const minDist = candidateRadius + other.radius + minExtraGap;
    if (Math.abs(candidateX - other.x) < minDist) {
      return false;
    }
  }
  return true;
}

/**
 * Legacy single-fruit spawn helper preserved for direct unit testing and simple launches.
 */
export function createSpawnedFruit(
  id: number,
  bounds: GameBounds,
  elapsedSeconds: number,
  gravityScale = 1,
  slotIndex = 0,
  volleySize = 1,
  rng: () => number = Math.random
): FruitEntity {
  const kind = pickRandomFruitKind(rng);
  const spec = FRUIT_CATALOG[kind];
  const radius = spec.baseRadius * bounds.scale;

  const sideMargin = Math.max(radius + 14, bounds.width * 0.14);
  const usableWidth = Math.max(80, bounds.width - sideMargin * 2);

  let x: number;
  if (volleySize > 1) {
    const segment = usableWidth / volleySize;
    x = Math.max(
      sideMargin,
      Math.min(bounds.width - sideMargin, sideMargin + segment * slotIndex + segment * (0.2 + rng() * 0.6))
    );
  } else {
    x = sideMargin + rng() * usableWidth;
  }

  const y = bounds.height + radius + 12 + rng() * 26;
  const bias = x < bounds.width * 0.5 ? 1 : -1;
  const desiredApexX = x + bounds.width * (0.1 + rng() * 0.24) * bias;
  const { vx, vy } = computeSafeLaunchVelocity(
    x,
    y,
    desiredApexX,
    0.58 + rng() * 0.24,
    bounds,
    gravityScale,
    radius,
    1
  );

  return buildEntity(id, 'fruit', kind, x, y, vx, vy, radius, elapsedSeconds, rng);
}

/**
 * Generate a complete Phase 02 volley matching the chosen spawn pattern,
 * respecting active-object caps, reachable portrait arcs, and anti-overlap bomb spacing.
 */
export function spawnVolley(
  pattern: SpawnPattern,
  desiredCount: number,
  params: DifficultyParams,
  bounds: GameBounds,
  activeEntities: FruitEntity[],
  nextId: () => number,
  rng: () => number = Math.random
): FruitEntity[] {
  const room = Math.max(0, params.maxActiveObjects - activeEntities.length);
  if (room === 0) {
    return [];
  }

  const count = Math.max(
    1,
    Math.min(
      room,
      pattern === 'single'
        ? 1
        : pattern === 'double'
          ? Math.max(2, Math.min(2, desiredCount))
          : pattern === 'cross'
            ? Math.max(2, Math.min(4, desiredCount))
            : desiredCount
    )
  );

  const gravityScale = params.launchSpeedScale;
  const hScale = params.horizontalSpeedScale;
  const placed: FruitEntity[] = [];
  const sideMargin = Math.max(46 * bounds.scale, bounds.width * 0.14);
  const usableWidth = Math.max(100, bounds.width - sideMargin * 2);

  // Determine whether this volley includes a bomb or rotten fruit (at most 1 bomb per volley for fairness).
  const includeBomb =
    pattern === 'mixed'
      ? room >= 2 && rng() < Math.max(params.bombProbability, 0.45)
      : count >= 2 && rng() < params.bombProbability;
  const includeRotten =
    pattern === 'mixed'
      ? room >= 2 && rng() < Math.max(params.rottenProbability, 0.45)
      : rng() < params.rottenProbability;

  // Decide entity types for each slot — bombs & rotten never take over the entire volley.
  const entityTypes: EntityType[] = new Array(count).fill('fruit');
  if (includeBomb && count >= 2) {
    const bombSlot = Math.floor(rng() * count);
    entityTypes[bombSlot] = 'bomb';
  }
  if (includeRotten && count >= 1) {
    const candidates = entityTypes
      .map((t, i) => (t === 'fruit' ? i : -1))
      .filter((i) => i >= 0);
    if (candidates.length > (count >= 2 ? 1 : 0)) {
      const rottenSlot = candidates[Math.floor(rng() * candidates.length)];
      entityTypes[rottenSlot] = 'rotten';
    }
  }

  for (let i = 0; i < count; i++) {
    const entityType = entityTypes[i];
    const kind = pickRandomFruitKind(rng);
    const radius =
      entityType === 'bomb'
        ? BOMB_BASE_RADIUS * bounds.scale
        : FRUIT_CATALOG[kind].baseRadius * bounds.scale;

    let spawnX = sideMargin + usableWidth * 0.5;
    let desiredApexX = spawnX;
    let peakFraction = 0.62 + rng() * 0.2;
    let spawnY = bounds.height + radius + 16 + rng() * 24;

    switch (pattern) {
      case 'single': {
        spawnX = sideMargin + rng() * usableWidth;
        const bias = spawnX < bounds.width * 0.5 ? 1 : -1;
        desiredApexX = spawnX + bias * bounds.width * (0.1 + rng() * 0.22);
        peakFraction = 0.64 + rng() * 0.18;
        break;
      }

      case 'double': {
        const isLeft = i === 0;
        spawnX = isLeft
          ? sideMargin + rng() * usableWidth * 0.34
          : sideMargin + usableWidth * (0.66 + rng() * 0.34);
        desiredApexX = isLeft
          ? bounds.width * (0.38 + rng() * 0.18)
          : bounds.width * (0.44 + rng() * 0.18);
        peakFraction = 0.62 + rng() * 0.18;
        break;
      }

      case 'arc': {
        const t = count > 1 ? i / (count - 1) : 0.5;
        spawnX = sideMargin + usableWidth * t;
        desiredApexX = sideMargin + usableWidth * (0.12 + t * 0.76);
        // Smooth symmetric rainbow curve peaking in the center!
        const arch = 1 - Math.abs(t - 0.5) * 2;
        peakFraction = 0.58 + arch * 0.22;
        spawnY = bounds.height + radius + 16 + (1 - arch) * 28;
        break;
      }

      case 'cross': {
        const fromLeft = i % 2 === 0;
        spawnX = fromLeft
          ? sideMargin + rng() * usableWidth * 0.2
          : bounds.width - sideMargin - rng() * usableWidth * 0.2;
        desiredApexX = fromLeft
          ? bounds.width * (0.52 + rng() * 0.24)
          : bounds.width * (0.24 + rng() * 0.24);
        peakFraction = 0.6 + rng() * 0.22;
        spawnY = bounds.height + radius + 18 + Math.floor(i / 2) * 32;
        break;
      }

      case 'shower': {
        const seg = usableWidth / count;
        spawnX = sideMargin + seg * i + seg * (0.15 + rng() * 0.7);
        desiredApexX = spawnX + (rng() - 0.5) * bounds.width * 0.22;
        peakFraction = 0.6 + rng() * 0.24;
        // Stagger launch depths slightly so shower cascades gracefully.
        spawnY = bounds.height + radius + 14 + rng() * 68;
        break;
      }

      case 'mixed': {
        const seg = usableWidth / count;
        spawnX = sideMargin + seg * i + seg * (0.2 + rng() * 0.6);
        const bias = spawnX < bounds.width * 0.5 ? 1 : -1;
        desiredApexX = spawnX + bias * bounds.width * (0.08 + rng() * 0.2);
        peakFraction = entityType === 'bomb' ? 0.56 + rng() * 0.16 : 0.64 + rng() * 0.18;
        spawnY = bounds.height + radius + 18 + (entityType === 'bomb' ? 24 : rng() * 34);
        break;
      }
    }

    // Enforce anti-overlap spacing, especially keeping bombs clearly separated from fruits.
    const extraGap = entityType === 'bomb' ? 26 * bounds.scale : 10 * bounds.scale;
    if (!isPositionClear(spawnX, radius, placed, extraGap)) {
      let nudged = false;
      for (let attempt = 1; attempt <= 6; attempt++) {
        const shift = (attempt % 2 === 0 ? 1 : -1) * Math.ceil(attempt / 2) * (radius * 1.1);
        const candidate = Math.max(
          sideMargin,
          Math.min(bounds.width - sideMargin, spawnX + shift)
        );
        if (isPositionClear(candidate, radius, placed, extraGap)) {
          spawnX = candidate;
          nudged = true;
          break;
        }
      }
      // If a bomb still overlaps tightly on a narrow screen, skip adding that unfair bomb.
      if (!nudged && entityType === 'bomb') {
        continue;
      }
    }

    const { vx, vy } = computeSafeLaunchVelocity(
      spawnX,
      spawnY,
      desiredApexX,
      peakFraction,
      bounds,
      gravityScale,
      radius,
      hScale
    );

    placed.push(
      buildEntity(
        nextId(),
        entityType,
        kind,
        spawnX,
        spawnY,
        vx,
        vy,
        radius,
        params.elapsedSeconds,
        rng
      )
    );
  }

  return placed;
}
