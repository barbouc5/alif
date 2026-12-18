import { useLayoutEffect, useRef } from 'react';

const modalStack: HTMLElement[] = [];
const modalListeners = new Set<() => void>();

export function subscribeModalLayers(listener: () => void) {
  modalListeners.add(listener);
  return () => { modalListeners.delete(listener); };
}

export function closeTopModal() {
  if (!modalStack.length) return false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  return true;
}

export function hasExerciseDialog() {
  return modalStack.some((modal) => modal.id !== 'alif-supervisor-panel');
}

export function useModalFocus<T extends HTMLElement>(
  open: boolean | string | null, onClose?: () => void, returnFocus?: () => HTMLElement | null,
) {
  const ref = useRef<T>(null);
  const handlers = useRef({ onClose, returnFocus });
  handlers.current = { onClose, returnFocus };

  useLayoutEffect(() => {
    const modal = ref.current;
    if (!open || !modal) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalStack.push(modal);
    modalListeners.forEach((listener) => listener());
    const stops = () => Array.from(modal.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, [tabindex]',
    )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') &&
      element.getClientRects().length > 0 && !element.closest('[inert], [aria-hidden="true"]') &&
      getComputedStyle(element).visibility === 'visible');

    (stops()[0] ?? modal).focus({ preventScroll: true });
    const handleKey = (event: KeyboardEvent) => {
      if (modalStack.at(-1) !== modal) return;
      if (event.key === 'Escape' && handlers.current.onClose) {
        event.preventDefault();
        event.stopPropagation();
        handlers.current.onClose();
      }
      if (event.key !== 'Tab') return;
      const elements = stops();
      const edge = event.shiftKey ? elements[0] : elements.at(-1);
      if (!edge || document.activeElement === edge || !modal.contains(document.activeElement)) {
        event.preventDefault();
        const next = event.shiftKey ? elements.at(-1) : elements[0];
        (next ?? modal).focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      const index = modalStack.lastIndexOf(modal);
      const wasTop = index === modalStack.length - 1;
      if (index >= 0) modalStack.splice(index, 1);
      modalListeners.forEach((listener) => listener());
      if (!wasTop) return;
      const target = handlers.current.returnFocus?.() ?? opener;
      if (target?.isConnected && !target.closest('[inert], [aria-hidden="true"]')) {
        target.focus({ preventScroll: true });
      }
    };
  }, [open]);

  return ref;
}
