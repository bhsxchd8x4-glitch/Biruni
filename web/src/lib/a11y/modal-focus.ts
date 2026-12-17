const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

/**
 * Svelte action for accessible modal dialogs:
 * - Captures previously focused element on mount and restores focus on destroy
 * - Moves initial focus inside the dialog
 * - Traps Tab / Shift+Tab navigation strictly inside the dialog
 */
export function trapModalFocus(node: HTMLElement): { destroy: () => void } {
  const previouslyFocused =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  if (!node.hasAttribute("tabindex")) {
    node.setAttribute("tabindex", "-1");
  }

  queueMicrotask(() => {
    const focusables = getFocusableElements(node);
    const preferred =
      focusables.find((el) => el.tagName === "INPUT" || el.tagName === "SELECT") ??
      focusables[0] ??
      node;
    preferred.focus({ preventScroll: true });
  });

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Tab") return;
    const focusables = getFocusableElements(node);
    if (focusables.length === 0) {
      event.preventDefault();
      node.focus();
      return;
    }
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const current = document.activeElement;

    if (event.shiftKey) {
      if (current === first || current === node || !node.contains(current)) {
        event.preventDefault();
        last.focus();
      }
    } else if (current === last || current === node || !node.contains(current)) {
      event.preventDefault();
      first.focus();
    }
  }

  node.addEventListener("keydown", handleKeydown);

  return {
    destroy() {
      node.removeEventListener("keydown", handleKeydown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    },
  };
}
