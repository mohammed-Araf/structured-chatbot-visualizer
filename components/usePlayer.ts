'use client';

import { useSyncExternalStore } from 'react';
import type { Player } from '@/lib/player';

/** Subscribe a component to the player clock (re-renders on every tick). */
export function usePlayerVersion(player: Player): number {
  return useSyncExternalStore(player.subscribe, player.getVersion, player.getVersion);
}
