import { getVfxQualityProfile, type VfxQualityProfile } from './storage';
import {
  FRUIT_CATALOG,
  ROTTEN_VISUALS,
  type FloatingCallout,
  type FruitKind,
  type MissMarker,
  type ShockwaveRing,
  type SliceSlash,
} from './types';

export interface JuiceParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  age: number;
  maxAge: number;
  kind: 'drop' | 'seed' | 'spark' | 'smoke' | 'ember';
  rotation: number;
  angularVelocity: number;
}

export interface WoodSplat {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  color: string;
  rotation: number;
  age: number;
  maxAge: number;
  variant: number;
}

const MAX_PARTICLES = 280;
const MAX_SPLATS = 16;
const MAX_SLASHES = 18;
const MAX_SHOCKWAVES = 10;
const MAX_CALLOUTS = 16;
const MAX_MISS_MARKERS = 6;

/**
 * Zero-GC fixed-capacity particle and effect pool updated in-place each frame.
 */
export class EffectsPool {
  readonly particles: JuiceParticle[] = [];
  readonly splats: WoodSplat[] = [];
  readonly slashes: SliceSlash[] = [];
  readonly shockwaves: ShockwaveRing[] = [];
  readonly callouts: FloatingCallout[] = [];
  readonly missMarkers: MissMarker[] = [];

  private particleCursor = 0;
  private splatCursor = 0;
  private vfxProfile: VfxQualityProfile = getVfxQualityProfile('high');

  applyVfxProfile(profile: VfxQualityProfile): void {
    this.vfxProfile = profile;
    const pCap = Math.max(10, Math.min(MAX_PARTICLES, profile.maxActiveParticles));
    for (let i = pCap; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    this.particleCursor = this.particleCursor % pCap;

    // Deactivate excess splatters if player lowered quality mid-run.
    let activeCount = 0;
    for (let i = 0; i < this.splats.length; i++) {
      if (this.splats[i].active) {
        activeCount++;
        if (activeCount > profile.maxActiveSplats) {
          this.splats[i].active = false;
        }
      }
    }
    if (!profile.enableShockwaves) {
      this.shockwaves.length = 0;
    }
    if (!profile.enableSlashStreaks) {
      this.slashes.length = 0;
    }
  }

  getActiveCounts(): {
    particles: number;
    splats: number;
    slashes: number;
    shockwaves: number;
    callouts: number;
  } {
    let particles = 0;
    for (let i = 0; i < this.particles.length; i++) {
      if (this.particles[i].active) particles++;
    }
    let splats = 0;
    for (let i = 0; i < this.splats.length; i++) {
      if (this.splats[i].active) splats++;
    }
    return {
      particles,
      splats,
      slashes: this.slashes.length,
      shockwaves: this.shockwaves.length,
      callouts: this.callouts.length,
    };
  }

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 3,
        color: '#fff',
        alpha: 1,
        age: 0,
        maxAge: 0.5,
        kind: 'drop',
        rotation: 0,
        angularVelocity: 0,
      });
    }

    for (let i = 0; i < MAX_SPLATS; i++) {
      this.splats.push({
        active: false,
        x: 0,
        y: 0,
        radius: 20,
        color: 'rgba(255,0,0,0.35)',
        rotation: 0,
        age: 0,
        maxAge: 5.2,
        variant: i % 6,
      });
    }
  }

  clear(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < this.splats.length; i++) {
      this.splats[i].active = false;
    }
    this.slashes.length = 0;
    this.shockwaves.length = 0;
    this.callouts.length = 0;
    this.missMarkers.length = 0;
    this.particleCursor = 0;
    this.splatCursor = 0;
  }

  private nextParticle(): JuiceParticle {
    const cap = Math.max(10, Math.min(MAX_PARTICLES, this.vfxProfile.maxActiveParticles));
    const idx = this.particleCursor % cap;
    this.particleCursor = (idx + 1) % cap;
    return this.particles[idx];
  }

  private nextSplat(): WoodSplat {
    const cap = Math.max(1, Math.min(MAX_SPLATS, this.vfxProfile.maxActiveSplats));
    const idx = this.splatCursor % cap;
    this.splatCursor = (this.splatCursor + 1) % cap;
    return this.splats[idx];
  }

  private pushShockwave(ring: ShockwaveRing): void {
    if (this.shockwaves.length >= MAX_SHOCKWAVES) {
      this.shockwaves.shift();
    }
    this.shockwaves.push(ring);
  }

  spawnSliceBurst(
    x: number,
    y: number,
    kind: FruitKind,
    cutAngle: number,
    radius: number,
    scale: number,
    isCritical = false
  ): void {
    const spec = FRUIT_CATALOG[kind];

    // Directional juice droplets spraying along the cut line.
    const baseCount = kind === 'watermelon' ? 22 : 16;
    const dropCount = Math.max(4, Math.round(baseCount * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < dropCount; i++) {
      const p = this.nextParticle();
      const spread = (Math.random() - 0.5) * Math.PI * 1.45;
      const baseAngle = i % 2 === 0 ? cutAngle : cutAngle + Math.PI;
      const angle = baseAngle + spread * 0.55;
      const speed = (130 + Math.random() * 340) * scale;

      p.active = true;
      p.kind = i % 5 === 0 ? 'spark' : 'drop';
      p.x = x + (Math.random() - 0.5) * radius * 0.45;
      p.y = y + (Math.random() - 0.5) * radius * 0.45;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - (60 + Math.random() * 140) * scale;
      p.radius = (p.kind === 'spark' ? 2.5 + Math.random() * 2.5 : 3.2 + Math.random() * 6.5) * scale;
      p.color = p.kind === 'spark' ? spec.juiceHighlight : spec.juiceColor;
      p.alpha = p.kind === 'spark' ? 0.95 : 0.92;
      p.age = 0;
      p.maxAge = 0.42 + Math.random() * 0.42;
      p.rotation = Math.random() * Math.PI * 2;
      p.angularVelocity = (Math.random() - 0.5) * 8;
    }

    // Golden precision burst for Critical Slice.
    if (isCritical) {
      const critCount = Math.max(4, Math.round(14 * this.vfxProfile.particleMultiplier));
      for (let i = 0; i < critCount; i++) {
        const p = this.nextParticle();
        const angle = (i / critCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = (170 + Math.random() * 210) * scale;
        p.active = true;
        p.kind = 'spark';
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.radius = (3 + Math.random() * 2.8) * scale;
        p.color = i % 2 === 0 ? '#fef08a' : '#f59e0b';
        p.alpha = 1;
        p.age = 0;
        p.maxAge = 0.48 + Math.random() * 0.2;
        p.rotation = 0;
        p.angularVelocity = 0;
      }

      if (this.vfxProfile.enableShockwaves) {
        this.pushShockwave({
          x,
          y,
          radius: radius * 0.55,
          maxRadius: radius * 2.15,
          color: '#fde047',
          lineWidth: 5 * scale,
          age: 0,
          maxAge: 0.32,
        });
      }
    }

    // Tumbling seeds on seeded fruits.
    if (kind === 'watermelon' || kind === 'kiwi' || kind === 'strawberry' || kind === 'apple') {
      const seedCount = kind === 'watermelon' ? 5 : 3;
      for (let i = 0; i < seedCount; i++) {
        const p = this.nextParticle();
        const angle = Math.random() * Math.PI * 2;
        const speed = (100 + Math.random() * 200) * scale;
        p.active = true;
        p.kind = 'seed';
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 120 * scale;
        p.radius = (kind === 'kiwi' ? 2.3 : 3.6) * scale;
        p.color = spec.seedColor;
        p.alpha = 1;
        p.age = 0;
        p.maxAge = 0.65 + Math.random() * 0.35;
        p.rotation = Math.random() * Math.PI * 2;
        p.angularVelocity = (Math.random() - 0.5) * 14;
      }
    }

    // Lingering organic wood board splatter stain.
    const s = this.nextSplat();
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = radius * (1.2 + Math.random() * 0.45);
    s.color = spec.splatColor;
    s.rotation = Math.random() * Math.PI * 2;
    s.age = 0;
    s.maxAge = 5.2;
    s.variant = Math.floor(Math.random() * 6);

    // Crisp slash flash streak.
    if (this.vfxProfile.enableSlashStreaks) {
      if (this.slashes.length >= MAX_SLASHES) {
        this.slashes.shift();
      }
      this.slashes.push({
        x,
        y,
        angle: cutAngle,
        length: radius * (isCritical ? 3.8 : 3.1),
        color: isCritical ? '#fde047' : spec.juiceHighlight,
        critical: isCritical,
        age: 0,
        maxAge: isCritical ? 0.28 : 0.22,
      });
    }
  }

  /** Murky brown-olive burst for slicing a rotten fruit. */
  spawnRottenBurst(
    x: number,
    y: number,
    cutAngle: number,
    radius: number,
    scale: number
  ): void {
    const count = Math.max(4, Math.round(16 * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = (90 + Math.random() * 240) * scale;
      p.active = true;
      p.kind = i % 3 === 0 ? 'smoke' : 'drop';
      p.x = x + (Math.random() - 0.5) * radius * 0.4;
      p.y = y + (Math.random() - 0.5) * radius * 0.4;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - (p.kind === 'smoke' ? 80 : 40) * scale;
      p.radius = (p.kind === 'smoke' ? 8 + Math.random() * 6 : 3.2 + Math.random() * 5) * scale;
      p.color = p.kind === 'smoke' ? 'rgba(92, 86, 48, 0.72)' : ROTTEN_VISUALS.juiceColor;
      p.alpha = 0.85;
      p.age = 0;
      p.maxAge = p.kind === 'smoke' ? 0.6 : 0.45 + Math.random() * 0.3;
      p.rotation = Math.random() * Math.PI * 2;
      p.angularVelocity = (Math.random() - 0.5) * 6;
    }

    const s = this.nextSplat();
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = radius * 1.3;
    s.color = ROTTEN_VISUALS.splatColor;
    s.rotation = Math.random() * Math.PI * 2;
    s.age = 0;
    s.maxAge = 4.6;
    s.variant = Math.floor(Math.random() * 6);

    if (this.vfxProfile.enableSlashStreaks) {
      if (this.slashes.length >= MAX_SLASHES) {
        this.slashes.shift();
      }
      this.slashes.push({
        x,
        y,
        angle: cutAngle,
        length: radius * 2.8,
        color: ROTTEN_VISUALS.juiceHighlight,
        critical: false,
        age: 0,
        maxAge: 0.2,
      });
    }
  }

  /** Continuous tiny ember spark flickering off a live bomb fuse tip. */
  spawnFuseSpark(x: number, y: number, scale: number): void {
    if (!this.vfxProfile.enableFuseSparks) return;
    const p = this.nextParticle();
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.8;
    const speed = (65 + Math.random() * 125) * scale;
    p.active = true;
    p.kind = 'ember';
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 35 * scale;
    p.radius = (1.6 + Math.random() * 2.1) * scale;
    p.color = Math.random() < 0.4 ? '#fef08a' : '#fb923c';
    p.alpha = 0.95;
    p.age = 0;
    p.maxAge = 0.22 + Math.random() * 0.16;
    p.rotation = 0;
    p.angularVelocity = 0;
  }

  /** Sparse VFX-capped cosmetic particle trailing off custom blades. */
  spawnBladeMotionParticle(
    x: number,
    y: number,
    color: string,
    scale: number,
    style: 'ember' | 'crystal' | 'neon' | 'spark' | 'star'
  ): void {
    if (!this.vfxProfile.enableFuseSparks && style !== 'ember') return;
    if (this.vfxProfile.particleMultiplier < 0.6 && Math.random() > 0.5) return;
    const p = this.nextParticle();
    const angle = Math.random() * Math.PI * 2;
    const speed = (style === 'ember' ? 42 : 28) * (0.4 + Math.random() * 0.8) * scale;
    p.active = true;
    p.kind = style === 'ember' ? 'ember' : 'spark';
    p.x = x + (Math.random() - 0.5) * 6 * scale;
    p.y = y + (Math.random() - 0.5) * 6 * scale;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - (style === 'ember' ? 32 : 8) * scale;
    p.radius = (style === 'star' ? 2.2 + Math.random() * 1.4 : 1.7 + Math.random() * 1.8) * scale;
    p.color = color;
    p.alpha = style === 'neon' ? 0.8 : 0.88;
    p.age = 0;
    p.maxAge = style === 'ember' ? 0.28 + Math.random() * 0.16 : 0.2 + Math.random() * 0.14;
    p.rotation = 0;
    p.angularVelocity = 0;
  }

  /** Controlled high-impact bomb explosion (embers, smoke, shockwave rings). */
  spawnExplosion(x: number, y: number, scale: number): void {
    // 1. Expanding fiery shockwaves.
    if (this.vfxProfile.enableShockwaves) {
      this.pushShockwave({
        x,
        y,
        radius: 18 * scale,
        maxRadius: 175 * scale,
        color: '#fef08a',
        lineWidth: 9 * scale,
        age: 0,
        maxAge: 0.36,
      });
      this.pushShockwave({
        x,
        y,
        radius: 10 * scale,
        maxRadius: 230 * scale,
        color: '#ef4444',
        lineWidth: 5 * scale,
        age: 0,
        maxAge: 0.48,
      });
    }

    // 2. Fiery embers spraying outward.
    const emberCount = Math.max(10, Math.round(36 * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < emberCount; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = (140 + Math.random() * 440) * scale;
      p.active = true;
      p.kind = 'ember';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 80 * scale;
      p.radius = (3 + Math.random() * 5.2) * scale;
      p.color = i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#ef4444';
      p.alpha = 1;
      p.age = 0;
      p.maxAge = 0.45 + Math.random() * 0.48;
      p.rotation = 0;
      p.angularVelocity = 0;
    }

    // 3. Dark soot smoke puffs.
    const smokeCount = Math.max(5, Math.round(16 * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < smokeCount; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = (45 + Math.random() * 190) * scale;
      p.active = true;
      p.kind = 'smoke';
      p.x = x + (Math.random() - 0.5) * 18 * scale;
      p.y = y + (Math.random() - 0.5) * 18 * scale;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 60 * scale;
      p.radius = (14 + Math.random() * 18) * scale;
      p.color = i % 2 === 0 ? '#27272a' : '#44403c';
      p.alpha = 0.85;
      p.age = 0;
      p.maxAge = 0.72 + Math.random() * 0.45;
      p.rotation = 0;
      p.angularVelocity = 0;
    }

    // 4. Char scorch mark left on the wood board.
    const s = this.nextSplat();
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = 86 * scale;
    s.color = 'rgba(14, 9, 6, 0.72)';
    s.rotation = Math.random() * Math.PI * 2;
    s.age = 0;
    s.maxAge = 7;
    s.variant = Math.floor(Math.random() * 6);
  }

  /** Crisp radiant burst when slicing an Arcade power-up. */
  spawnPowerUpBurst(x: number, y: number, color: string, scale: number): void {
    if (this.vfxProfile.enableShockwaves) {
      this.pushShockwave({
        x,
        y,
        radius: 14 * scale,
        maxRadius: 118 * scale,
        color,
        lineWidth: 6 * scale,
        age: 0,
        maxAge: 0.38,
      });
    }

    const count = Math.max(8, Math.round(20 * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      const speed = (140 + Math.random() * 240) * scale;
      p.active = true;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 40 * scale;
      p.radius = (3.2 + Math.random() * 3.4) * scale;
      p.color = i % 3 === 0 ? '#ffffff' : color;
      p.alpha = 1;
      p.age = 0;
      p.maxAge = 0.45 + Math.random() * 0.26;
      p.rotation = 0;
      p.angularVelocity = 0;
    }
  }

  /** Emerald protective deflect burst when Shield absorbs an Arcade bomb hit. */
  spawnShieldBlockBurst(x: number, y: number, scale: number): void {
    if (this.vfxProfile.enableShockwaves) {
      this.pushShockwave({
        x,
        y,
        radius: 22 * scale,
        maxRadius: 148 * scale,
        color: '#34d399',
        lineWidth: 8 * scale,
        age: 0,
        maxAge: 0.42,
      });
    }

    const count = Math.max(8, Math.round(22 * this.vfxProfile.particleMultiplier));
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = (120 + Math.random() * 260) * scale;
      p.active = true;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.radius = (3 + Math.random() * 3.5) * scale;
      p.color = i % 2 === 0 ? '#a7f3d0' : '#10b981';
      p.alpha = 1;
      p.age = 0;
      p.maxAge = 0.48 + Math.random() * 0.24;
      p.rotation = 0;
      p.angularVelocity = 0;
    }
  }

  spawnCallout(
    text: string,
    x: number,
    y: number,
    color: string,
    scale = 1,
    subtext?: string
  ): void {
    if (this.callouts.length >= MAX_CALLOUTS) {
      this.callouts.shift();
    }

    // Prevent simultaneous combo / critical / score callouts from stacking directly on top of each other.
    let adjustedY = y;
    const minSpacingY = 48 * Math.max(0.9, scale);
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let i = 0; i < this.callouts.length; i++) {
        const other = this.callouts[i];
        if (other.age > 0.55) continue;
        if (Math.abs(other.x - x) < 120 && Math.abs(other.y - adjustedY) < minSpacingY) {
          adjustedY = Math.min(adjustedY, other.y - minSpacingY);
          moved = true;
        }
      }
      if (!moved) break;
    }

    this.callouts.push({
      text,
      subtext,
      x,
      y: Math.max(82, adjustedY),
      vy: -76 * scale,
      color,
      scale,
      age: 0,
      maxAge: subtext ? 1.05 : 0.68,
    });
  }

  spawnMissMarker(x: number, y: number): void {
    if (this.missMarkers.length >= MAX_MISS_MARKERS) {
      this.missMarkers.shift();
    }
    this.missMarkers.push({
      x,
      y,
      age: 0,
      maxAge: 0.85,
    });
  }

  step(dt: number, gravity: number): void {
    const pCap = Math.max(10, Math.min(MAX_PARTICLES, this.vfxProfile.maxActiveParticles));
    for (let i = 0; i < pCap; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }

      const gravMult =
        p.kind === 'smoke' ? -0.12 : p.kind === 'spark' || p.kind === 'ember' ? 0.35 : 0.82;
      p.vy += gravity * gravMult * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(0.45, dt * (p.kind === 'smoke' ? 2.4 : 1.4));
      if (p.kind === 'smoke') {
        p.radius += dt * 18;
      }
      p.rotation += p.angularVelocity * dt;
      p.alpha = 1 - p.age / p.maxAge;
    }

    for (let i = 0; i < this.splats.length; i++) {
      const s = this.splats[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].age += dt;
      if (this.slashes[i].age >= this.slashes[i].maxAge) {
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.maxAge);
      const eased = 1 - (1 - t) * (1 - t);
      sw.radius = sw.maxRadius * eased;
      if (sw.age >= sw.maxAge) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.age += dt;
      c.y += c.vy * dt;
      c.vy *= 1 - Math.min(0.4, dt * 2.8);
      if (c.age >= c.maxAge) {
        this.callouts.splice(i, 1);
      }
    }

    for (let i = this.missMarkers.length - 1; i >= 0; i--) {
      this.missMarkers[i].age += dt;
      if (this.missMarkers[i].age >= this.missMarkers[i].maxAge) {
        this.missMarkers.splice(i, 1);
      }
    }
  }
}
