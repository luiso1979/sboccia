import { useEffect, useRef } from "react";

export type Draw = (
  ctx: CanvasRenderingContext2D,
  size: { readonly width: number; readonly height: number },
  density: number,
) => void;

/** Never more than three real pixels for one: nobody would see them. */
export const densityNow = (): number => Math.min(devicePixelRatio || 1, 3);

/** A canvas as big as its box, drawn again when the box or `draw` changes. */
export function Drawing({
  draw,
  className = "drawing",
}: {
  draw: Draw;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const observer = new ResizeObserver(() => {
      const density = densityNow();
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(density, density);
      draw(ctx, { width, height }, density);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
    };
  }, [draw]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
