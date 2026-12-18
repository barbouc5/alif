import { useLayoutEffect, useState } from 'react';

type Position = { left: number; top: number };
type Placement = { avatar?: Position };
const targetSize = 44;
const gap = 6;
const protectedZones = [
  'header button', 'header [data-global-stars]', '.visit-footer button', 'header button + div', 'header [role="status"]', 'header [role="alert"]', 'nav',
  'main button', 'main a', 'main [role="button"]', 'main input', 'main select', 'main textarea',
  'main [contenteditable]', 'main canvas', 'main img:not([alt=""])', 'main video',
  'main h1', 'main h2', 'main h3', 'main p', 'main span[dir]', 'main summary', 'main [role="status"]', 'main [role="alert"]',
  '[data-supervisor-home-label]',
].join(',');

function samePosition(first?: Position, second?: Position) {
  return first?.left === second?.left && first?.top === second?.top;
}

export function useSupervisorPlacement(root: HTMLElement | null, enabled: boolean) {
  const [placement, setPlacement] = useState<Placement>({});
  useLayoutEffect(() => {
    if (!root || !enabled) return;
    const header = root.querySelector('header');
    const stage = root.querySelector('main');
    const nav = root.querySelector('.visit-footer');
    let frame = 0;

    function measure() {
      frame = 0;
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const top = Math.ceil(header?.getBoundingClientRect().bottom ?? 0);
      const bottom = Math.floor(root!.querySelector('.visit-footer')?.getBoundingClientRect().top ?? height);
      const bounds = Array.from(root!.querySelectorAll(protectedZones), (element) =>
        element.closest('[aria-hidden="true"]') ? new DOMRect() : element.getBoundingClientRect(),
      ).filter((rect) => rect.width > 0 && rect.height > 0 &&
        rect.bottom > 0 && rect.top < height && rect.right > 0 && rect.left < width);

      const find = (candidates: Position[], w: number, h: number, avoid?: Position) =>
        candidates.find(({ left, top: y }) => left >= gap && y >= 0 &&
          left + w <= width - gap && y + h <= height &&
          (!avoid || left + w <= avoid.left || left >= avoid.left + targetSize ||
            y + h <= avoid.top || y >= avoid.top + targetSize) &&
          bounds.every((rect) => left + w + 2 <= rect.left || left >= rect.right + 2 ||
            y + h + 2 <= rect.top || y >= rect.bottom + 2));

      const left = gap;
      const right = width - gap - targetSize;
      const brand = header?.querySelector('[data-supervisor-brand], button:only-child')?.getBoundingClientRect();
      const floating = find([
        { left: right, top: bottom - targetSize - gap },
        { left, top: bottom - targetSize - gap },
        { left: right, top: top + gap },
        { left, top: top + gap },
        // The natural gap next to the logo can fit on dense pages.
        { left: Math.ceil(brand?.right ?? 48) + 2, top: 2 },
      ], targetSize, targetSize);
      const slot = root!.querySelector(
        '[data-supervisor-home-anchor], [data-supervisor-learning-anchor]',
      )?.getBoundingClientRect();
      const anchored = slot && slot.width && slot.top >= top ? find([{
        left: Math.round(slot.left + (slot.width - targetSize) / 2),
        top: Math.round(slot.top + (slot.height - targetSize) / 2),
      }], targetSize, targetSize) : undefined;
      const avatar = anchored ?? floating;
      setPlacement(previous => samePosition(previous.avatar,avatar) ? previous : {avatar});
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    const sizes = new ResizeObserver(schedule);
    for (const element of [root, header, stage, nav]) if (element) sizes.observe(element);
    const changes = new MutationObserver(schedule);
    changes.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['open', 'hidden', 'aria-hidden'] });
    window.addEventListener('resize', schedule);
    document.addEventListener('scroll', schedule, true);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener('resize', schedule);
      document.removeEventListener('scroll', schedule, true);
    };
  }, [root, enabled]);
  return enabled ? placement : {};
}
