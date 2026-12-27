'use client';

import { clamp } from '@/lib/format';
import type { PacketKind, Segment } from '@/lib/timeline';

const PACKET_ICONS: Record<PacketKind, string> = {
  prompt: '📝',
  auth: '🛂',
  query: '🔎',
  data: '📊',
  redacted: '🕵️',
  call: '📡',
  completion: '✅',
  denied: '⛔',
};

function easeInOutCubic(p: number): number {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function easeOutCubic(p: number): number {
  const q = 1 - p;
  return 1 - q * q * q;
}

/**
 * Renders the cartoon packet travelling along the SVG pipe for the current
 * timeline segment. Position is sampled from the real SVG path so packets
 * always follow the drawn pipes exactly.
 */
export function PacketsLayer({ seg, progress }: { seg: Segment | null; progress: number }) {
  if (!seg || !seg.packetPathId || !seg.packetKind) return null;
  const path = typeof document !== 'undefined' ? (document.getElementById(seg.packetPathId) as SVGPathElement | null) : null;
  if (!path || typeof path.getTotalLength !== 'function') return null;

  const kind = seg.packetKind;
  const reverse = Boolean(seg.packetReverse);
  const q = easeInOutCubic(clamp(progress, 0, 1));
  let total = 0;
  try {
    total = path.getTotalLength();
  } catch {
    return null;
  }
  if (!total) return null;

  const s = clamp((reverse ? 1 - q : q) * total, 0, total);
  const pt = path.getPointAtLength(s);
  const delta = reverse ? -5 : 5;
  const pt2 = path.getPointAtLength(clamp(s + delta, 0, total));

  let angle = Math.atan2(pt2.y - pt.y, pt2.x - pt.x);
  if (Math.hypot(pt2.x - pt.x, pt2.y - pt.y) < 0.01) angle = 0;
  // Keep packets mostly upright so their labels stay readable.
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;

  const wobble = kind === 'prompt' || kind === 'completion' || kind === 'denied' ? Math.sin(progress * 16) * 0.045 : 0;

  const pop = 0.58 + 0.42 * easeOutCubic(Math.min(1, progress * 8));
  const suckKinds: PacketKind[] = ['data', 'call', 'completion', 'query', 'auth'];
  const endSuck = suckKinds.includes(kind) ? 0.5 + 0.5 * clamp((1 - progress) / 0.16, 0, 1) : 1;
  const scale = pop * endSuck;

  return (
    <div
      className={`packet ${kind}`}
      style={{
        transform: `translate(${pt.x}px, ${pt.y}px) translate(-50%, -50%) rotate(${angle + wobble}rad) scale(${scale})`,
        transformOrigin: 'center center',
      }}
    >
      <div className="packet-box">
        <span className="p-icon">{PACKET_ICONS[kind]}</span>
        <span>{seg.packetLabel}</span>
      </div>
      {seg.packetSub ? <div className="packet-sub">{seg.packetSub}</div> : null}
    </div>
  );
}
