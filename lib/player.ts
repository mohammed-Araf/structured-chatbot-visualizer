'use client';

import { buildTimeline, localProgress, segmentAt, segmentIndexAt, type Segment, type Timeline } from './timeline';
import type { PipelineResult } from './types';

/**
 * Tiny deterministic animation clock. Every visual (packet positions, cell
 * highlights, machine phases, camera focus) is derived from the single
 * timeline position `t`, which makes pause / step / seek / speed trivial
 * and keeps the whole animation reproducible.
 */
export class Player {
  timeline: Timeline | null = null;
  t = 0;
  playing = false;
  speed = 1;
  followCam = true;
  finished = false;
  version = 0;
  onFinish: (() => void) | null = null;

  private listeners = new Set<() => void>();
  private raf = 0;
  private lastTs = 0;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getVersion = (): number => this.version;

  private emit(): void {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  load(result: PipelineResult, autoPlay = true): void {
    this.stopRaf();
    this.timeline = buildTimeline(result);
    this.t = 0;
    this.finished = false;
    this.emit();
    if (autoPlay) this.play();
  }

  clear(): void {
    this.stopRaf();
    this.timeline = null;
    this.playing = false;
    this.finished = false;
    this.t = 0;
    this.emit();
  }

  play(): void {
    if (!this.timeline) return;
    if (this.t >= this.timeline.total - 1) {
      this.t = 0;
      this.finished = false;
    }
    this.playing = true;
    this.lastTs = performance.now();
    this.startRaf();
    this.emit();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.stopRaf();
    this.emit();
  }

  toggle(): void {
    if (!this.timeline) return;
    if (this.playing) this.pause();
    else this.play();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.emit();
  }

  setFollowCam(v: boolean): void {
    this.followCam = v;
    this.emit();
  }

  restart(): void {
    if (!this.timeline) return;
    this.t = 0;
    this.finished = false;
    this.playing = true;
    this.lastTs = performance.now();
    this.startRaf();
    this.emit();
  }

  /** Jump to the start of the next stage (or to the end) and pause. */
  stepForward(): void {
    if (!this.timeline) return;
    this.playing = false;
    this.stopRaf();
    const idx = segmentIndexAt(this.timeline, this.t);
    const seg = this.timeline.segments[idx];
    // If we're very early in the current segment, "step" completes it.
    const target = this.t - seg.t0 < 30 ? seg.t1 : this.timeline.segments[idx + 1]?.t0 ?? this.timeline.total;
    this.t = Math.min(this.timeline.total, target);
    if (this.t >= this.timeline.total) {
      this.t = this.timeline.total;
      this.finished = true;
      this.emit();
      this.onFinish?.();
      return;
    }
    this.emit();
  }

  stepBackward(): void {
    if (!this.timeline) return;
    this.playing = false;
    this.stopRaf();
    const seg = segmentAt(this.timeline, this.t);
    if (this.t - seg.t0 > 180) {
      this.t = seg.t0;
    } else {
      const idx = segmentIndexAt(this.timeline, this.t);
      this.t = this.timeline.segments[Math.max(0, idx - 1)].t0;
    }
    this.finished = false;
    this.emit();
  }

  seek(t: number): void {
    if (!this.timeline) return;
    this.t = Math.max(0, Math.min(this.timeline.total, t));
    this.lastTs = performance.now();
    if (this.t >= this.timeline.total) {
      this.playing = false;
      this.stopRaf();
      if (!this.finished) {
        this.finished = true;
        this.emit();
        this.onFinish?.();
        return;
      }
    }
    this.emit();
  }

  skipToEnd(): void {
    if (!this.timeline) return;
    this.playing = false;
    this.stopRaf();
    this.t = this.timeline.total;
    const already = this.finished;
    this.finished = true;
    this.emit();
    if (!already) this.onFinish?.();
  }

  get currentSegment(): Segment | null {
    if (!this.timeline) return null;
    return segmentAt(this.timeline, this.t);
  }

  get currentIndex(): number {
    if (!this.timeline) return -1;
    return segmentIndexAt(this.timeline, this.t);
  }

  get progress(): number {
    if (!this.timeline || this.timeline.total === 0) return 0;
    return this.t / this.timeline.total;
  }

  segmentProgress(seg: Segment): number {
    return localProgress(seg, this.t);
  }

  private startRaf(): void {
    if (this.raf) return;
    const loop = (ts: number) => {
      this.raf = 0;
      if (!this.playing || !this.timeline) return;
      const dt = Math.min(120, ts - this.lastTs);
      this.lastTs = ts;
      const total = this.timeline.total;
      if (this.t + dt * this.speed >= total) {
        this.t = total;
        this.playing = false;
        this.finished = true;
        this.emit();
        this.onFinish?.();
        return;
      }
      this.t += dt * this.speed;
      this.emit();
      this.raf = requestAnimationFrame(loop);
    };
    const wasRaf = this.raf;
    if (wasRaf) cancelAnimationFrame(wasRaf);
    this.raf = requestAnimationFrame(loop);
  }

  private stopRaf(): void {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }
}
