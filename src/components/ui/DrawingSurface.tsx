import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { mountCanvasSurface } from '../../utils/canvasLifecycle';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface DrawingSurfaceProps extends Pick<React.ComponentPropsWithRef<'canvas'>, 'ref' | 'width' | 'height' | 'className' | 'aria-label'> {
  onPointerDown: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerMove: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerEnd: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerAbort?: React.PointerEventHandler<HTMLCanvasElement>;
}

export function DrawingSurface({
  ref: forwardedRef,
  width,
  height,
  onPointerDown,
  onPointerMove,
  onPointerEnd,
  onPointerAbort = onPointerEnd,
  ...canvas
}: DrawingSurfaceProps) {
  const localCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointer = useRef<number | null>(null);
  const surfaceLabelRef = useRef<string>(canvas['aria-label'] || 'DrawingSurface');
  surfaceLabelRef.current = canvas['aria-label'] || 'DrawingSurface';

  const setCanvasRef = useCallback(
    (node: HTMLCanvasElement | null) => {
      localCanvasRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef && typeof forwardedRef === 'object') {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );

  useIsomorphicLayoutEffect(() => {
    const element = localCanvasRef.current;
    if (!element) return;
    const surface = mountCanvasSurface(element, {
      label: surfaceLabelRef.current,
      fixedWidth: width,
      fixedHeight: height,
    });
    return () => {
      pointer.current = null;
      surface.release();
    };
  }, [width, height]);

  const finish = (event: React.PointerEvent<HTMLCanvasElement>, handler: React.PointerEventHandler<HTMLCanvasElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    handler(event);
  };

  return (
    <canvas
      {...canvas}
      ref={setCanvasRef}
      width={width}
      height={height}
      style={{ touchAction: 'none' }}
      onPointerDown={(event) => {
        if (pointer.current !== null || event.button !== 0) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        onPointerDown(event);
      }}
      onPointerMove={(event) => {
        if (pointer.current === event.pointerId) onPointerMove(event);
      }}
      onPointerUp={(event) => finish(event, onPointerEnd)}
      onPointerCancel={(event) => finish(event, onPointerAbort)}
      onLostPointerCapture={(event) => finish(event, onPointerAbort)}
    />
  );
}
