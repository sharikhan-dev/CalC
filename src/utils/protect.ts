declare const __IS_PROD_BUILD__: boolean | undefined;

/**
 * Runtime inspection deterrence: blocks common DevTools & View-Source shortcuts
 * and context menu in the browser, and silences console output in production builds.
 */
export function initRuntimeProtection(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const blockContextMenu = (e: Event) => {
    e.preventDefault();
  };

  window.addEventListener('contextmenu', blockContextMenu, { capture: true });
  document.addEventListener('contextmenu', blockContextMenu, { capture: true });

  const blockShortcuts = (e: KeyboardEvent) => {
    const key = (e.key || '').toLowerCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;

    if (
      e.key === 'F12' ||
      (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
      (ctrlOrMeta && key === 'u')
    ) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  window.addEventListener('keydown', blockShortcuts, { capture: true });
  document.addEventListener('keydown', blockShortcuts, { capture: true });

  const isProdBuild =
    (typeof __IS_PROD_BUILD__ !== 'undefined' && __IS_PROD_BUILD__) ||
    import.meta.env.PROD;

  if (isProdBuild) {
    const noop = () => {};
    const methods = [
      'log',
      'debug',
      'info',
      'warn',
      'table',
      'dir',
      'trace',
      'group',
      'groupCollapsed',
    ] as const;
    for (const method of methods) {
      try {
        (console as unknown as Record<string, unknown>)[method] = noop;
      } catch {
        // ignore read-only console properties
      }
    }
  }
}
