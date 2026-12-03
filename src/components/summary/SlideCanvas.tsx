import { createElement, useEffect, useRef } from 'react';
import { Slide } from '../../types/summary';
import { ANIM_END, H, ImageMap, W, drawSlide } from '../../utils/summary/draw';

// <canvas> для веба: react-native-web рендерит через react-dom, поэтому DOM-элемент можно создать напрямую

interface StaticProps {
  slide: Slide;
  images: ImageMap;
  width: number;
  footer?: string;
  version?: number;  // меняется, когда догрузились картинки или шрифты
}

// Слайд в конечном состоянии (миниатюры в настройке)
export function StaticSlide({ slide, images, width, footer, version }: StaticProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const height = Math.round((width * H) / W);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform((width * dpr) / W, 0, 0, (width * dpr) / W, 0, 0);
    drawSlide(ctx, slide, ANIM_END + 10, images, footer);
  }, [slide, images, width, height, footer, version]);
  return createElement('canvas', { ref, style: { width, height, borderRadius: Math.max(4, width * 0.03), display: 'block' } });
}

interface LiveProps {
  slide: Slide;
  images: ImageMap;
  width: number;
  footer?: string;
  getTime: () => number;  // секунды с начала слайда
  version?: number;
}

// Слайд с анимацией: перерисовывается каждый кадр
export function LiveSlide({ slide, images, width, footer, getTime, version }: LiveProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const height = Math.round((width * H) / W);
  const timeRef = useRef(getTime);
  timeRef.current = getTime;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext('2d')!;
    const scale = (width * dpr) / W;
    let raf = 0;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawSlide(ctx, slide, reduce ? ANIM_END + 10 : timeRef.current(), images, footer);
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [slide, images, width, height, footer, version]);
  return createElement('canvas', { ref, style: { width, height, display: 'block' } });
}
