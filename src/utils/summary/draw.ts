import { ImageRef, Slide } from '../../types/summary';
import { SectionId, sectionColor } from '../sections';

// Рисует слайд итогов на canvas. Одна и та же функция работает и в приложении (кадр за кадром),
// и для PNG (последний кадр), и для видео (кадры по времени), поэтому анимация везде одинаковая.
// Координаты в «пикселях сторис» 1080×1920, масштаб задаёт вызывающий.

export const W = 1080;
export const H = 1920;
export const SLIDE_SECONDS = 6.5;
export const ANIM_END = 3;  // к этому моменту всё уже на месте: кадр для PNG

const PAD = 84;
const TOP = 150;
const BOTTOM = 1720;
const DISPLAY = '"Unbounded", "Arial Black", sans-serif';
const TEXT = '"Golos Text", "Helvetica Neue", Arial, sans-serif';
const INK = '#f6efe2';
const NEUTRAL = '#2a2018';

export type ImageMap = Map<string, CanvasImageSource & { width: number; height: number }>;
export const imageKey = (r: ImageRef) => `${r.folder}/${r.slug}/${r.name}`;

// ── Цвета ───────────────────────────────────────────────────────────────

function hex(c: string): [number, number, number] {
  const h = c.replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
function mix(a: string, b: string, k: number): string {
  const [x, y] = [hex(a), hex(b)];
  return `rgb(${x.map((v, i) => Math.round(v * k + y[i] * (1 - k))).join(',')})`;
}
export const deep = (s: SectionId, k = 0.55) => mix(sectionColor(s), '#0b0907', k);
export const light = (s: SectionId) => mix(sectionColor(s), '#ffffff', 0.55);

export function slideBackground(slide: Slide): string {
  if (slide.type === 'months') return '#1d1a24';
  if (!slide.section || slide.type === 'cover' || slide.type === 'flower') return NEUTRAL;
  return deep(slide.section, slide.type === 'total' ? 0.42 : slide.type === 'count' ? 0.6 : 0.5);
}

// ── Время ───────────────────────────────────────────────────────────────

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const appear = (t: number, d: number) => easeOut(clamp((t - 0.15 - d * 0.14) / 0.6));

// ── Текст ───────────────────────────────────────────────────────────────

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width || !line) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Подбирает размер шрифта, чтобы текст влез в maxLines строк
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, min: number, width: number, maxLines: number) {
  for (let size = px; size >= min; size -= 4) {
    ctx.font = font(size);
    const lines = wrap(ctx, text, width);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= width)) return { size, lines };
  }
  ctx.font = font(min);
  return { size: min, lines: wrap(ctx, text, width).slice(0, maxLines) };
}

interface Painter {
  ctx: CanvasRenderingContext2D;
  t: number;
  y: number;    // текущая высота «курсора» сверху вниз
  d: number;    // номер появляющегося элемента
  images: ImageMap;
}

function fade(p: Painter, draw: (dy: number) => void, d = p.d++) {
  const k = appear(p.t, d);
  if (k <= 0) return;
  p.ctx.save();
  p.ctx.globalAlpha *= k;
  draw((1 - k) * 36);
  p.ctx.restore();
}

function kicker(p: Painter, text?: string) {
  if (!text) return;
  const y = p.y;
  fade(p, dy => {
    p.ctx.font = `600 44px ${TEXT}`;
    p.ctx.fillStyle = 'rgba(255,255,255,0.78)';
    p.ctx.fillText(text, PAD, y + 44 + dy);
  });
  p.y += 76;
}

function big(p: Painter, value?: string, unit?: string, sizePx = 280) {
  if (!value) return;
  const { ctx } = p;
  const d = p.d;
  const k = easeOut(clamp((p.t - 0.2) / 1.1));
  const shown = /^\d+$/.test(value) ? String(Math.round(parseInt(value, 10) * k)) : value;
  let size = sizePx;
  ctx.font = `900 ${size}px ${DISPLAY}`;
  while (ctx.measureText(value).width > W - PAD * 2 && size > 120) { size -= 10; ctx.font = `900 ${size}px ${DISPLAY}`; }
  const numW = ctx.measureText(value).width;
  const y = p.y + size * 0.78;
  fade(p, dy => {
    ctx.font = `900 ${size}px ${DISPLAY}`;
    ctx.fillStyle = INK;
    ctx.fillText(shown, PAD - size * 0.03, y + dy);
  });
  p.y += size * 0.86;
  if (unit) {
    ctx.font = `700 64px ${DISPLAY}`;
    const unitW = ctx.measureText(unit).width;
    if (PAD + numW + 28 + unitW <= W - PAD) {
      fade(p, dy => {
        ctx.font = `700 64px ${DISPLAY}`;
        ctx.fillStyle = INK;
        ctx.fillText(unit, PAD + numW + 24, y + dy);
      }, d + 1);
      p.y += 30;
    } else {
      const uy = p.y + 64;
      fade(p, dy => {
        ctx.font = `700 64px ${DISPLAY}`;
        ctx.fillStyle = INK;
        ctx.fillText(unit, PAD, uy + dy);
      }, d + 1);
      p.y += 100;
    }
  } else {
    p.y += 30;
  }
  p.d = d + 2;
}

function title(p: Painter, text?: string, px = 88) {
  if (!text) return;
  const { ctx } = p;
  const { size, lines } = fit(ctx, text, s => `700 ${s}px ${DISPLAY}`, px, 52, W - PAD * 2, 3);
  const y = p.y;
  fade(p, dy => {
    ctx.font = `700 ${size}px ${DISPLAY}`;
    ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText(l, PAD, y + size * 0.9 + i * size * 1.12 + dy));
  });
  p.y += lines.length * size * 1.12 + 34;
}

function para(p: Painter, text?: string, px = 46, alpha = 0.94) {
  if (!text) return;
  const { ctx } = p;
  ctx.font = `400 ${px}px ${TEXT}`;
  const lines = wrap(ctx, text, W - PAD * 2);
  const y = p.y;
  fade(p, dy => {
    ctx.font = `400 ${px}px ${TEXT}`;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    lines.forEach((l, i) => ctx.fillText(l, PAD, y + px + i * px * 1.4 + dy));
  });
  p.y += lines.length * px * 1.4 + 28;
}

function footnote(p: Painter, text?: string) {
  if (!text) return;
  const { ctx } = p;
  ctx.font = `400 34px ${TEXT}`;
  const lines = wrap(ctx, text, W - PAD * 2);
  const y0 = BOTTOM - lines.length * 46;
  fade(p, dy => {
    ctx.font = `400 34px ${TEXT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    lines.forEach((l, i) => ctx.fillText(l, PAD, y0 + 34 + i * 46 + dy));
  }, p.d + 3);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawImage(ctx: CanvasRenderingContext2D, img: ImageMap extends Map<string, infer V> ? V : never, x: number, y: number, w: number, h: number, r: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s;
  const ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  ctx.restore();
}

// ── Цветок ──────────────────────────────────────────────────────────────

function flower(p: Painter, counts: Slide['counts'], cx: number, cy: number, radius: number, delay = 0) {
  if (!counts || counts.length === 0) return;
  const { ctx } = p;
  const max = Math.max(...counts.map(c => c.n));
  const n = Math.max(counts.length, 5);
  counts.forEach((c, i) => {
    const k = easeOut(clamp((p.t - 0.25 - (delay + i) * 0.12) / 0.8));
    // Лёгкий «перелёт» в конце — лепесток распускается
    const s = k < 1 ? k * (1 + 0.12 * Math.sin(k * Math.PI)) : 1;
    if (s <= 0) return;
    const len = radius * (0.38 + 0.62 * Math.sqrt(c.n / max)) * s;
    const a = (i * 2 * Math.PI) / n - Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, -len / 2 - radius * 0.07, Math.max(radius * 0.12, len * 0.32), len / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = sectionColor(c.section);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.stroke();
    ctx.restore();
  });
  const k = easeOut(clamp((p.t - 0.2) / 0.5));
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.1 * k, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
}

// ── Нижние блоки ────────────────────────────────────────────────────────

function barRows(p: Painter, rows: NonNullable<Slide['rows']>, top: number, bottom: number, fallback: SectionId | undefined) {
  const { ctx } = p;
  const max = Math.max(...rows.map(r => r.value));
  const rowH = Math.min(88, (bottom - top) / rows.length);
  ctx.font = `500 42px ${TEXT}`;
  const labelW = Math.min(420, Math.max(...rows.map(r => ctx.measureText(r.label).width)) + 28);
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    const d = p.d + i * 0.5;
    const k = easeOut(clamp((p.t - 0.45 - i * 0.08) / 1));
    fade(p, dy => {
      ctx.font = `500 42px ${TEXT}`;
      ctx.fillStyle = INK;
      let label = r.label;
      while (ctx.measureText(label).width > labelW - 28 && label.length > 3) label = label.slice(0, -2) + '…';
      ctx.fillText(label, PAD, y + rowH / 2 + 14 + dy);
      ctx.font = `700 40px ${DISPLAY}`;
      const val = r.display ?? String(r.value);
      const vw = ctx.measureText(val).width;
      ctx.fillText(val, W - PAD - vw, y + rowH / 2 + 14 + dy);
      const bw = (W - PAD * 2 - labelW - vw - 28) * (r.value / max) * k;
      roundRect(ctx, PAD + labelW, y + rowH / 2 - 14 + dy, Math.max(bw, 8), 28, 14);
      const s = r.section ?? fallback;
      ctx.fillStyle = s ? light(s) : '#ffffff';
      ctx.fill();
    }, d);
  });
  p.d += rows.length * 0.5 + 1;
}

function chips(p: Painter, list: string[], top: number, bottom: number): number {
  const { ctx } = p;
  let size = 40;
  let layout: { x: number; y: number; w: number; s: string }[] = [];
  for (; size >= 28; size -= 4) {
    ctx.font = `500 ${size}px ${TEXT}`;
    layout = [];
    let x = PAD;
    let y = top;
    const h = size * 1.9;
    for (const raw of list) {
      let s = raw;
      while (ctx.measureText(s).width > W - PAD * 2 - size * 1.4 && s.length > 4) s = s.slice(0, -2) + '…';
      const w = ctx.measureText(s).width + size * 1.2;
      if (x + w > W - PAD) { x = PAD; y += h + 16; }
      layout.push({ x, y, w, s });
      x += w + 14;
    }
    if (layout.length === 0 || layout[layout.length - 1].y + h <= bottom) break;
  }
  const h = size * 1.9;
  layout.forEach((c, i) => {
    fade(p, dy => {
      ctx.font = `500 ${size}px ${TEXT}`;
      roundRect(ctx, c.x, c.y + dy, c.w, h, h / 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillText(c.s, c.x + size * 0.6, c.y + h / 2 + size * 0.36 + dy);
    }, p.d + i * 0.15);
  });
  p.d += layout.length * 0.15 + 1;
  return layout.length ? layout[layout.length - 1].y + h : top;
}

function covers(p: Painter, refs: NonNullable<Slide['images']>, top: number, bottom: number, align: 'top' | 'bottom' = 'bottom') {
  const { ctx } = p;
  const avail = refs.map(r => p.images.get(imageKey(r))).filter(Boolean) as NonNullable<ReturnType<ImageMap['get']>>[];
  const shown = avail.length ? avail : [];
  const n = shown.length;
  if (n === 0 || bottom - top < 160) return;
  const cols = n <= 4 ? n : n <= 8 ? 4 : 4;
  const rows = Math.ceil(Math.min(n, 12) / cols);
  const gap = 18;
  let cw = (W - PAD * 2 - gap * (cols - 1)) / cols;
  let ch = cw * 1.5;
  if (rows * ch + (rows - 1) * gap > bottom - top) {
    ch = (bottom - top - (rows - 1) * gap) / rows;
    cw = ch / 1.5;
  }
  const x0 = (W - (cols * cw + (cols - 1) * gap)) / 2;
  const y0 = align === 'top' ? top : bottom - (rows * ch + (rows - 1) * gap);
  shown.slice(0, cols * rows).forEach((img, i) => {
    const x = x0 + (i % cols) * (cw + gap);
    const y = y0 + Math.floor(i / cols) * (ch + gap);
    const k = easeOut(clamp((p.t - 0.5 - i * 0.07) / 0.6));
    if (k <= 0) return;
    ctx.save();
    ctx.globalAlpha *= k;
    ctx.translate(x + cw / 2, y + ch / 2 + (1 - k) * 60);
    ctx.rotate((1 - k) * (i % 2 ? 0.08 : -0.08));
    drawImage(ctx, img, -cw / 2, -ch / 2, cw, ch, 14);
    ctx.restore();
  });
}

// ── Слайд ───────────────────────────────────────────────────────────────

export function drawSlide(ctx: CanvasRenderingContext2D, slide: Slide, t: number, images: ImageMap, footer?: string) {
  ctx.save();
  ctx.fillStyle = slideBackground(slide);
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  const p: Painter = { ctx, t, y: TOP, d: 0, images };

  switch (slide.type) {
    case 'cover': {
      kicker(p, slide.kicker);
      big(p, slide.big, undefined, 300);
      para(p, slide.text, 52);
      flower(p, slide.counts, W * 0.62, H * 0.66, 400);
      break;
    }
    case 'total': {
      kicker(p, slide.kicker);
      big(p, slide.big, slide.bigUnit);
      para(p, slide.text);
      if (slide.rows?.length) {
        const h = Math.min(slide.rows.length * 92, BOTTOM - p.y - 40);
        barRows(p, slide.rows, BOTTOM - h, BOTTOM, undefined);
      }
      break;
    }
    case 'count': {
      kicker(p, slide.kicker);
      big(p, slide.big, slide.bigUnit);
      para(p, slide.text);
      if (slide.images?.length) covers(p, slide.images, p.y + 20, BOTTOM);
      else if (slide.dots) dots(p, slide.dots);
      else if (slide.chips?.length) chips(p, slide.chips, p.y + 20, BOTTOM);
      break;
    }
    case 'top': {
      kicker(p, slide.kicker);
      title(p, slide.title);
      para(p, slide.text);
      if (slide.rows?.length) ladder(p, slide.rows, p.y + 10, slide.footnote ? BOTTOM - 110 : BOTTOM);
      footnote(p, slide.footnote);
      break;
    }
    case 'bars': {
      kicker(p, slide.kicker);
      title(p, slide.title, 80);
      if (slide.rows?.length) {
        const h = Math.min(slide.rows.length * 100, 560);
        barRows(p, slide.rows, p.y + 20, p.y + 20 + h, slide.section);
        p.y += h + 60;
      }
      const textTop = slide.text ? BOTTOM - 240 : BOTTOM;
      if (slide.images?.length) covers(p, slide.images, p.y, textTop - 30, 'top');
      if (slide.text) { p.y = Math.max(p.y, textTop); para(p, slide.text); }
      footnote(p, slide.footnote);
      break;
    }
    case 'span': {
      kicker(p, slide.kicker);
      big(p, slide.big, slide.bigUnit, 240);
      para(p, slide.text);
      if (slide.values?.length) span(p, slide.values, slide.axis, p.y + 40, Math.min(p.y + 520, BOTTOM - 200));
      footnote(p, slide.footnote);
      break;
    }
    case 'speed': {
      kicker(p, slide.kicker);
      big(p, slide.big, slide.bigUnit, 240);
      para(p, slide.text);
      if (slide.second) {
        p.y = Math.max(p.y + 60, H * 0.52);
        kicker(p, slide.second.kicker);
        big(p, slide.second.big, slide.second.bigUnit, 200);
        para(p, slide.second.text);
      }
      break;
    }
    case 'chips': {
      kicker(p, slide.kicker);
      title(p, slide.title);
      para(p, slide.text);
      {
        const bottom = slide.footnote ? BOTTOM - 110 : BOTTOM;
        // С картинками плашкам отводим верх, а картинки занимают остаток до низа
        const chipsBottom = slide.images?.length ? p.y + 20 + (bottom - p.y) * 0.4 : bottom;
        if (slide.chips?.length) p.y = chips(p, slide.chips, p.y + 20, chipsBottom) + 40;
        if (slide.images?.length) covers(p, slide.images, p.y, bottom, 'top');
      }
      footnote(p, slide.footnote);
      break;
    }
    case 'months': {
      kicker(p, slide.kicker);
      title(p, slide.title, 80);
      para(p, slide.text);
      if (slide.months) months(p, slide, Math.max(p.y + 40, BOTTOM - 760), BOTTOM);
      break;
    }
    case 'flower': {
      kicker(p, slide.kicker);
      flower(p, slide.counts, W / 2, H * 0.4, 380);
      legend(p, slide.counts ?? [], H * 0.66);
      break;
    }
  }

  if (footer && (slide.type === 'flower' || slide.type === 'cover')) {
    ctx.font = `400 32px ${TEXT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(footer, PAD, BOTTOM + 40);
  }
  ctx.restore();
}

function dots(p: Painter, d: NonNullable<Slide['dots']>) {
  const { ctx } = p;
  const total = d.filled + d.outlined;
  const cols = 10;
  const gap = 16;
  const size = (W - PAD * 2 - gap * (cols - 1)) / cols;
  const top = p.y + 20;
  // Бумажные книги вперемешку не нужны: сначала заполненные, потом контурные
  for (let i = 0; i < total; i++) {
    const x = PAD + (i % cols) * (size + gap);
    const y = top + Math.floor(i / cols) * (size + gap);
    const k = easeOut(clamp((p.t - 0.5 - i * 0.025) / 0.35));
    if (k <= 0) continue;
    const r = (size / 2) * k;
    ctx.beginPath();
    if (i < d.filled) {
      ctx.arc(x + size / 2, y + size / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
    } else {
      ctx.roundRect(x + size / 2 - r * 0.85, y + size / 2 - r * 0.85, r * 1.7, r * 1.7, 6);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }
  p.y = top + Math.ceil(total / cols) * (size + gap) + 20;
  para(p, d.legend, 34, 0.7);
}

function ladder(p: Painter, rows: NonNullable<Slide['rows']>, top: number, bottom: number) {
  const { ctx } = p;
  const rowH = Math.min(150, (bottom - top) / rows.length);
  const hasImg = rows.some(r => r.image && p.images.has(imageKey(r.image)));
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    fade(p, dy => {
      ctx.font = `700 44px ${DISPLAY}`;
      ctx.fillStyle = INK;
      ctx.fillText(String(i + 1), PAD, y + rowH / 2 + 16 + dy);
      let x = PAD + 70;
      const img = r.image ? p.images.get(imageKey(r.image)) : undefined;
      if (hasImg) {
        const ih = rowH - 24;
        if (img) drawImage(ctx, img, x, y + 12 + dy, ih / 1.5, ih, 8);
        x += ih / 1.5 + 28;
      }
      ctx.font = `700 40px ${DISPLAY}`;
      const val = r.display ?? String(r.value);
      const vw = ctx.measureText(val).width;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(val, W - PAD - vw, y + rowH / 2 + 16 + dy);
      ctx.font = `500 44px ${TEXT}`;
      ctx.fillStyle = INK;
      let label = r.label;
      const maxW = W - PAD - vw - 30 - x;
      while (ctx.measureText(label).width > maxW && label.length > 3) label = label.slice(0, -2) + '…';
      ctx.fillText(label, x, y + rowH / 2 + 16 + dy);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(PAD, y + rowH - 2 + dy, W - PAD * 2, 2);
    }, p.d + i * 0.6);
  });
  p.d += rows.length * 0.6 + 1;
}

function span(p: Painter, values: number[], axis: [string, string] | undefined, top: number, bottom: number) {
  const { ctx } = p;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const range = Math.max(1, hi - lo);
  // Сколько книг на каждый год: высота столбика
  const per = new Map<number, number>();
  values.forEach(v => per.set(v, (per.get(v) ?? 0) + 1));
  const maxPer = Math.max(...per.values());
  const h = bottom - top;
  const k = easeOut(clamp((p.t - 0.5) / 1.2));
  [...per.entries()].forEach(([year, n]) => {
    const x = PAD + ((year - lo) / range) * (W - PAD * 2 - 14);
    const bh = (0.25 + 0.75 * n / maxPer) * h * k;
    roundRect(ctx, x, bottom - bh, 14, bh, 7);
    ctx.fillStyle = INK;
    ctx.fill();
  });
  ctx.fillStyle = INK;
  ctx.fillRect(PAD, bottom, W - PAD * 2, 4);
  if (axis) {
    fade(p, dy => {
      ctx.font = `500 36px ${TEXT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(axis[0], PAD, bottom + 56 + dy);
      const w = ctx.measureText(axis[1]).width;
      ctx.fillText(axis[1], W - PAD - w, bottom + 56 + dy);
    });
  }
}

function months(p: Painter, slide: Slide, top: number, bottom: number) {
  const { ctx } = p;
  const ms = slide.months!;
  const secs = slide.monthSections ?? [];
  const max = Math.max(1, ...ms.map(m => m.bySection.reduce((a, b) => a + b, 0)));
  const gap = 12;
  const bw = (W - PAD * 2 - gap * 11) / 12;
  const chartBottom = bottom - 60;
  const unit = (chartBottom - top) / max;
  ms.forEach((m, i) => {
    const x = PAD + i * (bw + gap);
    const k = easeOut(clamp((p.t - 0.4 - i * 0.06) / 0.7));
    let y = chartBottom;
    m.bySection.forEach((n, j) => {
      if (!n) return;
      const h = n * unit * k;
      ctx.fillStyle = light(secs[j]);
      roundRect(ctx, x, y - h + 2, bw, h - 4, 6);
      ctx.fill();
      y -= h;
    });
    ctx.font = `500 32px ${TEXT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    const lw = ctx.measureText(m.label).width;
    ctx.fillText(m.label, x + (bw - lw) / 2, bottom - 10);
  });
}

function legend(p: Painter, counts: NonNullable<Slide['counts']>, top: number) {
  const { ctx } = p;
  const colW = (W - PAD * 2) / 2;
  counts.forEach((c, i) => {
    const x = PAD + (i % 2) * colW;
    const y = top + Math.floor(i / 2) * 88;
    fade(p, dy => {
      ctx.beginPath();
      ctx.ellipse(x + 18, y + 26 + dy, 14, 22, Math.PI / 4, 0, Math.PI * 2);
      ctx.fillStyle = sectionColor(c.section);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = `700 54px ${DISPLAY}`;
      ctx.fillStyle = INK;
      const n = String(c.n);
      ctx.fillText(n, x + 56, y + 46 + dy);
      const nw = ctx.measureText(n).width;
      ctx.font = `400 42px ${TEXT}`;
      ctx.fillText(c.label, x + 56 + nw + 16, y + 46 + dy);
    }, 6 + i * 0.4);
  });
}

// ── Шрифты ──────────────────────────────────────────────────────────────

let fontsReady: Promise<void> | null = null;

// Шрифты сторис грузятся с Google Fonts один раз; без сети слайды рисуются запасными
export function loadSlideFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    if (typeof document === 'undefined') return;
    const href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;900&family=Golos+Text:wght@400;500;600&display=swap';
    if (!document.querySelector(`link[href="${href}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
      await new Promise<void>(resolve => { link.onload = () => resolve(); link.onerror = () => resolve(); });
    }
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('900 100px "Unbounded"', '2026 Итоги'),
          document.fonts.load('700 100px "Unbounded"', '2026 Итоги'),
          document.fonts.load('400 40px "Golos Text"', 'Итоги'),
          document.fonts.load('500 40px "Golos Text"', 'Итоги'),
          document.fonts.load('600 40px "Golos Text"', 'Итоги'),
        ]),
        new Promise(r => setTimeout(r, 4000)),
      ]);
    } catch {}
  })();
  return fontsReady;
}
