import React, { useRef } from 'react';

interface DrawingSurfaceProps extends Pick<React.ComponentPropsWithRef<'canvas'>, 'ref' | 'width' | 'height' | 'className' | 'aria-label'> {
  onPointerDown: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerMove: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerEnd: React.PointerEventHandler<HTMLCanvasElement>;
}

export function DrawingSurface({ onPointerDown, onPointerMove, onPointerEnd, ...canvas }: DrawingSurfaceProps) {
  const pointer = useRef<number | null>(null);
  const end: React.PointerEventHandler<HTMLCanvasElement> = (event) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    onPointerEnd(event);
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
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  );
}
