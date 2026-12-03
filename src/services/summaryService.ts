import { zipSync } from 'fflate';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ImageRef, Slide, Summary } from '../types/summary';
import { DiaryData } from '../utils/summary/entries';
import { exhibitionsSection, lecturesSection, theatreSection } from '../utils/eventSections';
import { ANIM_END, H, ImageMap, W, drawSlide, imageKey } from '../utils/summary/draw';
import { booksCollection } from './booksService';
import { Collection, loadAll, syncCollection } from './cardsService';
import { GitHubError, getFile, saveFile } from './github';
import { imagePath, imageUrl } from './images';
import { concertsCollection } from './concertsService';
import { moviesCollection } from './moviesService';
import { seriesCollection } from './seriesService';
import { Settings } from './storage';

// ── Данные ──────────────────────────────────────────────────────────────

async function cardsOf<T extends { slug: string }>(c: Collection<T>, settings: Settings): Promise<T[]> {
  const cached = await c.cache.get();
  if (cached) {
    try {
      if (await syncCollection(c, settings)) return (await c.cache.get()) ?? cached;
    } catch {}
    return cached;
  }
  return loadAll(c, settings);
}

// Все разделы дневника: из кэша, если он уже есть, иначе с GitHub
export async function loadDiary(settings: Settings): Promise<DiaryData> {
  const [books, films, series, concerts, theatre, exhibitions, lectures] = await Promise.all([
    cardsOf(booksCollection, settings),
    cardsOf(moviesCollection, settings),
    cardsOf(seriesCollection, settings),
    cardsOf(concertsCollection, settings),
    cardsOf(theatreSection.collection, settings),
    cardsOf(exhibitionsSection.collection, settings),
    cardsOf(lecturesSection.collection, settings),
  ]);
  return { books, films, series, concerts, theatre, exhibitions, lectures };
}

// ── Файл итогов в репозитории ───────────────────────────────────────────

export const summaryPath = (period: string) => `summaries/${period.slice(0, 4)}/${period}.json`;

export async function loadSavedSummary(settings: Settings, period: string): Promise<Summary | null> {
  try {
    const { content } = await getFile(settings, summaryPath(period));
    const data = JSON.parse(content) as Summary;
    return Array.isArray(data.slides) ? data : null;
  } catch (e) {
    if (e instanceof GitHubError && e.type === 'not_found') return null;
    if (e instanceof SyntaxError) return null;
    throw e;
  }
}

export async function saveSummary(settings: Settings, summary: Summary): Promise<string> {
  const path = summaryPath(summary.period);
  let sha: string | undefined;
  try {
    sha = (await getFile(settings, path)).sha;
  } catch (e) {
    if (!(e instanceof GitHubError && e.type === 'not_found')) throw e;
  }
  const content = JSON.stringify(summary, null, 2) + '\n';
  return saveFile(settings, path, content, sha, `${sha ? 'Update' : 'Add'} ${path}`);
}

// ── Картинки ────────────────────────────────────────────────────────────

export function slideImages(slides: Slide[]): ImageRef[] {
  const refs = new Map<string, ImageRef>();
  for (const s of slides) {
    for (const r of s.images ?? []) refs.set(imageKey(r), r);
    for (const row of s.rows ?? []) if (row.image) refs.set(imageKey(row.image), row.image);
  }
  return [...refs.values()];
}

// Обложки и афиши для canvas; недоступные просто пропускаются
export async function loadSlideImages(refs: ImageRef[], settings: Settings, into: ImageMap = new Map()): Promise<ImageMap> {
  await Promise.all(refs.map(async r => {
    const key = imageKey(r);
    if (into.has(key)) return;
    try {
      const url = await imageUrl(imagePath(r.folder, r.slug, r.name), r.name, settings);
      const img = new Image();
      img.src = url;
      await img.decode();
      into.set(key, img);
    } catch {}
  }));
  return into;
}

// ── Экспорт ─────────────────────────────────────────────────────────────

function canvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

export const footerText = () => (typeof location !== 'undefined' ? location.host : '');

export function slideFileName(summary: Summary, slide: Slide, index: number): string {
  return `${summary.period}-${String(index + 1).padStart(2, '0')}-${slide.id.replace(/\./g, '-')}.png`;
}

export function renderSlidePng(slide: Slide, images: ImageMap): Promise<Blob> {
  const c = canvas();
  drawSlide(c.getContext('2d')!, slide, ANIM_END + 10, images, footerText());
  return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Меню «Поделиться» телефона, а где его нет (компьютер) — просто скачивание
export async function shareOrDownload(blob: Blob, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  downloadBlob(blob, name);
  return 'downloaded';
}

export async function zipSlides(summary: Summary, slides: Slide[], images: ImageMap, onProgress?: (done: number) => void): Promise<Blob> {
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < slides.length; i++) {
    const png = await renderSlidePng(slides[i], images);
    files[slideFileName(summary, slides[i], i)] = new Uint8Array(await png.arrayBuffer());
    onProgress?.(i + 1);
  }
  // PNG уже сжат, второй раз жать нет смысла
  const zipped = zipSync(files, { level: 0 });
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
}

// ── Видео ───────────────────────────────────────────────────────────────

const FPS = 30;
const FADE = 0.4;  // секунды плавной смены слайдов

export const videoSupported = () => typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window;

// H.264 открывается везде; VP9 в MP4 — запасной вариант для браузеров без кодировщика H.264
const CODECS: { codec: string; mux: 'avc' | 'vp9' }[] = [
  { codec: 'avc1.640028', mux: 'avc' },
  { codec: 'avc1.4d0028', mux: 'avc' },
  { codec: 'avc1.420028', mux: 'avc' },
  { codec: 'vp09.00.40.08', mux: 'vp9' },
];

async function pickCodec() {
  for (const c of CODECS) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec: c.codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS });
      if (r.supported) return c;
    } catch {}
  }
  return null;
}

// MP4 9:16 со слайдами, анимацией и плавной сменой; кодирует браузер (WebCodecs), без сервера
export async function makeVideo(
  slides: Slide[],
  images: ImageMap,
  secondsPerSlide: number,
  onProgress?: (k: number) => void,
): Promise<Blob> {
  const picked = videoSupported() ? await pickCodec() : null;
  if (!picked) throw new Error('unsupported');

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: picked.mux, width: W, height: H, frameRate: FPS },
    fastStart: 'in-memory',
  });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: e => { failure = e; },
  });
  encoder.configure({ codec: picked.codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS });

  const c = canvas();
  const ctx = c.getContext('2d')!;
  const footer = footerText();
  const perSlide = Math.round(secondsPerSlide * FPS);
  const total = perSlide * slides.length;
  for (let f = 0; f < total; f++) {
    if (failure) throw failure;
    const i = Math.floor(f / perSlide);
    const local = (f % perSlide) / FPS;
    drawSlide(ctx, slides[i], local, images, footer);
    const left = secondsPerSlide - local;
    if (i < slides.length - 1 && left < FADE) {
      ctx.save();
      ctx.globalAlpha = 1 - left / FADE;
      drawSlide(ctx, slides[i + 1], 0, images, footer);
      ctx.restore();
    }
    const frame = new VideoFrame(c, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
    frame.close();
    // Не копим кадры в очереди кодировщика и даём экрану обновить прогресс
    while (encoder.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 5));
    if (f % 15 === 0) {
      onProgress?.(f / total);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  muxer.finalize();
  onProgress?.(1);
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
