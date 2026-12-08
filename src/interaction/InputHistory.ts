import type { HistoryEntry } from '../core/types';

const DEFAULT_MAX_HISTORY = 30;

export function pushHistoryEntry(
  history: HistoryEntry[],
  entry: HistoryEntry,
  maxEntries = DEFAULT_MAX_HISTORY
): HistoryEntry[] {
  return [...history.slice(-(maxEntries - 1)), entry];
}

export function stepHistoryUp(history: HistoryEntry[], currentIndex: number): number {
  if (history.length === 0) return -1;
  return currentIndex === -1 ? history.length - 1 : Math.max(0, currentIndex - 1);
}

export function stepHistoryDown(history: HistoryEntry[], currentIndex: number): number {
  if (history.length === 0 || currentIndex === -1) return -1;
  return currentIndex + 1 < history.length ? currentIndex + 1 : -1;
}
