import { useLayoutEffect, useState } from 'react';

type Position = { left: number; top: number };
type BubblePosition = Position & { width: number };
type Placement = { avatar?: Position; bubble?: BubblePosition };
const targetSize = 44;
const gap = 6;
const protectedZones = [
  'header button', 'header button + div', 'header [role="status"]', 'header [role="alert"]', 'nav',
  'main button', 'main a', 'main [role="button"]', 'main input', 'main select', 'main textarea',
  'main [contenteditable]', 'main canvas', 'main img:not([alt=""])', 'main video',
  'main h1', 'main h2', 'main h3', 'main p', 'main span[dir]', 'main summary', 'main [role="status"]', 'main [role="alert"]',
  '[data-supervisor-home-label]',
].join(',');

function samePosition(first?: Position, second?: Position) {
  return first?.left === second?.left && first?.top === second?.top;
}

export function useSupervisorPlacement(root: HTMLElement | null, bubble: HTMLElement | null, enabled: boolean, withAvatar: boolean) {
  const [placement, setPlacement] = useState<Placement>({});
  useLayoutEffect(() => {
    if (!root || !enabled) return;
    const header = root.querySelector('header');
    const stage = root.querySelector('main');
    const nav = root.querySelector('nav');
    let frame = 0;

    function measure() {
      frame = 0;
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const top = Math.ceil(header?.getBoundingClientRect().bottom ?? 0);
      const bottom = Math.floor(nav?.getBoundingClientRect().top ?? height);
      const bounds = Array.from(root!.querySelectorAll(protectedZones), (element) =>
        element.getBoundingClientRect(),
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
      const floating = withAvatar ? find([
        { left: right, top: bottom - targetSize - gap },
        { left, top: bottom - targetSize - gap },
        { left: right, top: top + gap },
        { left, top: top + gap },
        // The natural gap next to the logo can fit on dense pages.
        { left: Math.ceil(brand?.right ?? 48) + 2, top: 2 },
      ], targetSize, targetSize) : undefined;
      const slot = withAvatar ? root!.querySelector(
        '[data-supervisor-home-anchor], [data-supervisor-learning-anchor]',
      )?.getBoundingClientRect() : undefined;
      const anchored = slot && slot.width && slot.top >= top ? find([{
        left: Math.round(slot.left + (slot.width - targetSize) / 2),
        top: Math.round(slot.top + (slot.height - targetSize) / 2),
      }], targetSize, targetSize) : undefined;
      const floatingAvatar = floating ?? anchored;
      let adjacent: Position | undefined;
      let message: BubblePosition | undefined;
      if (bubble) {
        const currentWidth = bubble.style.width;
        for (const size of ['max-content', '154px', '96px']) {
          bubble.style.width = size;
          const { width: w, height: h } = bubble.getBoundingClientRect();
          const end = Math.floor(width - w - gap);
          const lanes = [end, Math.round((width - w) / 2), left];
          const near = floatingAvatar ? [
            { left: Math.max(left, Math.min(end, floatingAvatar.left)), top: floatingAvatar.top + targetSize + gap },
            { left: Math.max(left, Math.min(end, floatingAvatar.left)), top: floatingAvatar.top - h - gap },
          ] : [];
          // Try the edges and the gaps between the visible controls.
          const bands = [...new Set([top + gap, bottom - h - gap, ...bounds.flatMap((rect) => [
            Math.ceil(rect.bottom) + gap, Math.floor(rect.top) - h - gap,
          ])])].filter((y) => y >= top && y + h <= bottom);
          const position = find([...near, ...bands.flatMap((y) => lanes.map((x) => ({ left: x, top: y })))], w, h, floatingAvatar);
          if (position) {
            message = { ...position, width: w };
            if (anchored) {
              const { left: x, top: y } = position;
              adjacent = find([
                { left: x - targetSize - gap, top: y },
                { left: x + w + gap, top: y },
                { left: x, top: y - targetSize - gap },
                { left: x, top: y + h + gap },
              ], targetSize, targetSize);
            }
            break;
          }
        }
        bubble.style.width = currentWidth;
      }

      const avatar = message ? adjacent ?? floatingAvatar : anchored ?? floating;
      setPlacement((previous) => samePosition(previous.avatar, avatar) &&
        samePosition(previous.bubble, message) && previous.bubble?.width === message?.width
        ? previous : { avatar, bubble: message });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    const sizes = new ResizeObserver(schedule);
    for (const element of [root, header, stage, nav, bubble]) if (element) sizes.observe(element);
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
  }, [root, bubble, enabled, withAvatar]);
  return enabled ? placement : {};
}
