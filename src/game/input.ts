import { clientToCanvas, type Point2D } from './geometry';
import type { TrailPoint } from './types';

export interface SwipeSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  speed: number;
}

const TRAIL_MAX_AGE = 0.14;
const DEFAULT_MAX_TRAIL_POINTS = 26;

/**
 * Handles unified touch & mouse Pointer Events, smooth blade trail storage,
 * continuous segment emission (including coalesced high-Hz samples), and swipe
 * lifecycle callbacks for combos.
 */
export class SwipeInput {
  readonly trail: TrailPoint[] = [];

  private canvas: HTMLCanvasElement;
  private activePointerId: number | null = null;
  private lastPoint: Point2D | null = null;
  private lastTimestamp = 0;
  private cachedRect: DOMRect | null = null;
  private maxTrailPoints = DEFAULT_MAX_TRAIL_POINTS;
  private pendingSegments: SwipeSegment[] = [];
  private onFirstGesture?: () => void;
  private onSwipeSwoosh?: (speed: number) => void;
  private onSwipeEnd?: () => void;
  private lastSwooshAt = 0;
  private enabled = false;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: {
      onFirstGesture?: () => void;
      onSwipeSwoosh?: (speed: number) => void;
      onSwipeEnd?: () => void;
    } = {}
  ) {
    this.canvas = canvas;
    this.onFirstGesture = callbacks.onFirstGesture;
    this.onSwipeSwoosh = callbacks.onSwipeSwoosh;
    this.onSwipeEnd = callbacks.onSwipeEnd;
    this.attach();
  }

  isSwiping(): boolean {
    return this.activePointerId !== null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.resetPointer(false);
    }
  }

  resetPointer(notifySwipeEnd = true): void {
    const wasActive = this.activePointerId !== null;
    this.activePointerId = null;
    this.lastPoint = null;
    this.pendingSegments.length = 0;
    if (wasActive && notifySwipeEnd) {
      this.onSwipeEnd?.();
    }
  }

  clearAll(): void {
    this.resetPointer(false);
    this.trail.length = 0;
  }

  consumeSegments(): SwipeSegment[] {
    if (this.pendingSegments.length === 0) {
      return [];
    }
    const out = this.pendingSegments.slice();
    this.pendingSegments.length = 0;
    return out;
  }

  step(dt: number): void {
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].age += dt;
      if (this.trail[i].age >= this.trail[i].maxAge) {
        this.trail.splice(i, 1);
      }
    }
  }

  setMaxTrailPoints(max: number): void {
    this.maxTrailPoints = Math.max(8, Math.min(40, Math.round(max)));
    if (this.trail.length > this.maxTrailPoints) {
      this.trail.splice(0, this.trail.length - this.maxTrailPoints);
    }
  }

  invalidateRect(): void {
    this.cachedRect = null;
  }

  private getCanvasRect(): DOMRect {
    if (!this.cachedRect) {
      this.cachedRect = this.canvas.getBoundingClientRect();
    }
    return this.cachedRect;
  }

  private pushTrailPoint(x: number, y: number, speed: number): void {
    if (this.trail.length >= this.maxTrailPoints) {
      this.trail.shift();
    }
    this.trail.push({
      x,
      y,
      age: 0,
      maxAge: TRAIL_MAX_AGE,
      speed,
    });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.onFirstGesture?.();
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.activePointerId !== null) return;

    e.preventDefault();
    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support.
    }

    this.cachedRect = this.canvas.getBoundingClientRect();
    const p = clientToCanvas(e.clientX, e.clientY, this.cachedRect);
    this.lastPoint = p;
    this.lastTimestamp = performance.now();
    this.pushTrailPoint(p.x, p.y, 0);
  };

  private processMoveSample(
    clientX: number,
    clientY: number,
    now: number,
    rect: DOMRect
  ): void {
    if (!this.lastPoint) return;
    const dtMs = Math.max(4, now - this.lastTimestamp);
    const p = clientToCanvas(clientX, clientY, rect);

    const dx = p.x - this.lastPoint.x;
    const dy = p.y - this.lastPoint.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.2) {
      return;
    }

    const speed = (dist / dtMs) * 1000;

    // Emit the full segment so ultra-fast swipes never skip targets.
    this.pendingSegments.push({
      ax: this.lastPoint.x,
      ay: this.lastPoint.y,
      bx: p.x,
      by: p.y,
      speed,
    });

    // Subdivide long visual jumps for a silkier blade ribbon.
    const steps = Math.min(4, Math.max(1, Math.floor(dist / 22)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      this.pushTrailPoint(
        this.lastPoint.x + dx * t,
        this.lastPoint.y + dy * t,
        speed
      );
    }

    if (speed > 920 && now - this.lastSwooshAt > 240) {
      this.lastSwooshAt = now;
      this.onSwipeSwoosh?.(speed);
    }

    this.lastPoint = p;
    this.lastTimestamp = now;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.enabled || this.activePointerId !== e.pointerId || !this.lastPoint) {
      return;
    }

    e.preventDefault();
    const rect = this.getCanvasRect();
    const coalesced =
      typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    if (coalesced && coalesced.length > 0) {
      for (let i = 0; i < coalesced.length; i++) {
        const ce = coalesced[i];
        const ts = typeof ce.timeStamp === 'number' && ce.timeStamp > 0 ? ce.timeStamp : performance.now();
        this.processMoveSample(ce.clientX, ce.clientY, ts, rect);
      }
    } else {
      this.processMoveSample(e.clientX, e.clientY, performance.now(), rect);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId === e.pointerId) {
      try {
        if (this.canvas.hasPointerCapture?.(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors on canceled/synthetic events.
      }
      this.resetPointer(true);
    }
  };

  private handleBlur = (): void => {
    this.resetPointer(true);
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.resetPointer(true);
    }
  };

  private handleRectInvalidation = (): void => {
    this.cachedRect = null;
  };

  private attach(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    this.canvas.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleRectInvalidation);
    window.addEventListener('scroll', this.handleRectInvalidation, true);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleRectInvalidation);
    window.removeEventListener('scroll', this.handleRectInvalidation, true);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}
