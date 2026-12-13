import React, { useRef } from 'react';

interface DrawingSurfaceProps extends Pick<React.ComponentPropsWithRef<'canvas'>, 'ref' | 'width' | 'height' | 'className' | 'aria-label'> {
  onPointerDown: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerMove: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerEnd: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerAbort?: React.PointerEventHandler<HTMLCanvasElement>;
}

export function DrawingSurface({ onPointerDown, onPointerMove, onPointerEnd, onPointerAbort = onPointerEnd, ...canvas }: DrawingSurfaceProps) {
  const pointer = useRef<number | null>(null);
  const finish = (event: React.PointerEvent<HTMLCanvasElement>, handler: React.PointerEventHandler<HTMLCanvasElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    handler(event);
  };

  return (
    <canvas
      {...canvas}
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
