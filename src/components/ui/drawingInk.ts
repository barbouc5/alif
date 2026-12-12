export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  mode: 'pen' | 'eraser';
  color: string;
  width: number;
  points: DrawingPoint[];
}

export function getCanvasCoordinates(event: {
  currentTarget: HTMLCanvasElement;
  clientX: number;
  clientY: number;
}) {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  return { px: x * canvas.width, py: y * canvas.height, normX: x * 100, normY: y * 100 };
}

export function drawStrokeOnContext(ctx: CanvasRenderingContext2D, stroke: DrawingStroke) {
  const [start] = stroke.points;
  if (!start) return;
  ctx.save();
  ctx.globalCompositeOperation = stroke.mode === 'eraser' ? 'destination-out' : 'source-over';
  ctx.fillStyle = ctx.strokeStyle = stroke.mode === 'eraser' ? '#000' : stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (stroke.points.length === 1) {
    ctx.arc(start.x, start.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(start.x, start.y);
    for (let index = 1; index < stroke.points.length; index += 1) {
      const point = stroke.points[index];
      ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
