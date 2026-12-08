import type { MenuOverlay } from '../core/types';

export function openMenu(
  current: MenuOverlay | null,
  type: MenuOverlay['type']
): MenuOverlay | null {
  if (current?.type === type) return null;
  return { type, page: 0, selectedIndex: 0 };
}

export function moveMenuSelection(
  menu: MenuOverlay,
  delta: number,
  itemCount: number
): MenuOverlay {
  if (itemCount <= 0) return menu;
  const current = menu.selectedIndex ?? 0;
  const next = (current + delta + itemCount) % itemCount;
  return { ...menu, selectedIndex: next };
}
