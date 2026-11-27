import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let lockCount = 0;
function lockScroll() {
  if (lockCount++ === 0) document.documentElement.style.overflow = 'hidden';
  return () => {
    if (--lockCount === 0) document.documentElement.style.overflow = '';
  };
}

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  label: string;
  /** center: small card · modal: large card (full-screen on mobile) · full: edge-to-edge */
  variant?: 'center' | 'modal' | 'full';
  children: ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  label,
  variant = 'center',
  children,
  className = '',
}: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const prevFocus = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = panel.current;
      (
        el?.querySelector<HTMLElement>('[data-autofocus]') ??
        el?.querySelector<HTMLElement>(FOCUSABLE) ??
        el
      )?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (n) => n.offsetParent !== null,
        );
        if (items.length === 0) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      unlock();
      prevFocus?.focus?.();
    };
  }, [open]);

  const layout =
    variant === 'full'
      ? 'inset-0 h-dvh'
      : variant === 'modal'
        ? 'inset-0 h-dvh md:inset-auto md:left-1/2 md:top-1/2 md:h-auto md:w-[min(1000px,94vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl'
        : 'inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-2xl pb-safe md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[90dvh] md:w-[min(400px,92vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:pb-0';

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="presentation">
          <motion.div
            className={`absolute inset-0 ${variant === 'full' ? 'bg-black' : 'bg-black/65'}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            className={`absolute overflow-hidden bg-bg text-fg shadow-2xl outline-none ${layout} ${className}`}
            initial={{
              opacity: 0,
              scale: variant === 'full' ? 1 : 0.98,
              y: variant === 'center' ? 28 : variant === 'full' ? 20 : 12,
            }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{
              opacity: 0,
              scale: variant === 'full' ? 1 : 0.98,
              y: variant === 'center' ? 24 : variant === 'full' ? 20 : 12,
            }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          >
            {variant === 'center' && (
              <div className="flex justify-center pt-2 md:hidden" aria-hidden="true">
                <span className="h-1 w-10 rounded-full bg-line" />
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
