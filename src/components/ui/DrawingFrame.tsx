import type { ReactNode } from 'react';

const formats = {
  square: 'aspect-square w-[min(100cqw,100cqh,390px)]',
  wide: 'aspect-[2/1] w-[min(100cqw,200cqh)]',
  paper: 'aspect-[70/99] w-[min(100cqw,calc(100cqh*70/99),680px)]',
};

export function DrawingFrame({ format = 'square', className = '', children }: {
  format?: keyof typeof formats;
  className?: string;
  children: ReactNode;
}) {
  return (
    // The workspace has a usable minimum. The stage scrolls if its other content needs more room.
    <div className="grid flex-1 min-h-36 min-w-0 place-items-center [container-type:size]">
      <div className={`@container relative overflow-hidden select-none ${formats[format]} ${className}`}>
        {children}
      </div>
    </div>
  );
}
