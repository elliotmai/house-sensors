import React, { useEffect, useMemo, useRef } from 'react';
import { drawHouse } from './houseCanvas';

/**
 * The canvas under the house map. It repaints when the scene changes and when
 * its size changes, and nowhere else, so there is no animation loop to drain
 * a phone. Decorative only: the room buttons above it carry the words.
 */
const HouseCanvas = ({ scene }) => {
  const ref = useRef(null);
  const key = useMemo(() => JSON.stringify(scene), [scene]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const paint = () => {
      const box = canvas.getBoundingClientRect();
      if (box.width < 40 || box.height < 40) return; // hidden, or not laid out yet
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(box.width * dpr));
      canvas.height = Math.max(1, Math.round(box.height * dpr));
      drawHouse(ctx, box.width, box.height, dpr, scene);
    };
    paint();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(paint);
    ro.observe(canvas);
    return () => ro.disconnect();
    // The scene is compared by its JSON key, so an equal scene does not repaint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
};

export default HouseCanvas;
