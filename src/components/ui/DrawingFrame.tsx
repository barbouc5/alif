import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { observeCanvasResize } from '../../utils/canvasLifecycle';

const formats = {
  square: 'aspect-square w-[min(100cqw,100cqh,390px)]',
  wide: 'aspect-[2/1] w-[min(100cqw,200cqh)]',
  paper: 'aspect-[70/99] w-[min(100cqw,calc(100cqh*70/99),680px)]',
};

const legacySizes = {
  square: { ratio: 1, maxWidth: 390 },
  wide: { ratio: 2, maxWidth: Number.POSITIVE_INFINITY },
  paper: { ratio: 70 / 99, maxWidth: 680 },
};

export function DrawingFrame({ format = 'square', className = '', children }: {
  format?: keyof typeof formats;
  className?: string;
  children: ReactNode;
}) {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const useLegacySize = typeof CSS !== 'undefined' &&
    (!CSS.supports('aspect-ratio', '1') || !CSS.supports('width', '1cqw'));

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    const frame = frameRef.current;
    if (!useLegacySize || !workspace || !frame || typeof ResizeObserver !== 'function') return;

    const { ratio, maxWidth } = legacySizes[format];
    let lastWidthPx = '';
    let lastHeightPx = '';
    const sizeFrame = () => {
      const width = Math.floor(Math.min(workspace.clientWidth, workspace.clientHeight * ratio, maxWidth));
      const widthPx = `${width}px`;
      const heightPx = `${Math.floor(width / ratio)}px`;
      if (widthPx !== lastWidthPx) {
        frame.style.width = widthPx;
        lastWidthPx = widthPx;
      }
      if (heightPx !== lastHeightPx) {
        frame.style.height = heightPx;
        lastHeightPx = heightPx;
      }
    };

    sizeFrame();
    return observeCanvasResize(workspace, sizeFrame);
  }, [format, useLegacySize]);

  return (
    // The workspace has a usable minimum. The stage scrolls if its other content needs more room.
    <div ref={workspaceRef} style={useLegacySize ? { contain: 'size' } : undefined} className="grid flex-1 min-h-36 min-w-0 place-items-center [container-type:size]">
      <div ref={frameRef} className={`@container relative overflow-hidden select-none ${formats[format]} ${className}`}>
        {children}
      </div>
    </div>
  );
}
