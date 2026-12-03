import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../context/LanguageContext';
import { Language, t } from '../../services/i18n';
import { getSettings } from '../../services/storage';
import {
  downloadBlob, footerText, loadDiary, loadSavedSummary, loadSlideImages, makeVideo, renderSlidePng,
  saveSummary, shareOrDownload, slideFileName, slideImages, summaryPath, videoSupported, zipSlides,
} from '../../services/summaryService';
import { todayIso } from '../../services/cardsService';
import { Slide, Summary } from '../../types/summary';
import { H, ImageMap, SLIDE_SECONDS, W, loadSlideFonts } from '../../utils/summary/draw';
import { Entry, toEntries } from '../../utils/summary/entries';
import { generateYearSummary, mergeWithPrevious } from '../../utils/summary/generate';
import { LiveSlide, StaticSlide } from './SlideCanvas';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const tr = (lang: Language, key: string, vars: Record<string, string | number> = {}) =>
  t(lang, `summary.ui.${key}`).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

type Phase = 'loading' | 'ready' | 'error';

// Итоги года: просмотр сторис, настройка состава и порядка, сохранение в репозиторий, экспорт
export default function SummaryScreen({ visible, onClose }: Props) {
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [saved, setSaved] = useState<Summary | null>(null);
  const [draft, setDraft] = useState<Summary | null>(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<'play' | 'edit'>('play');
  const [images] = useState<ImageMap>(() => new Map());
  const [imgVersion, setImgVersion] = useState(0);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const years = useMemo(() => {
    const ys = [...new Set(entries.map(e => parseInt(e.date.slice(0, 4), 10)).filter(y => y > 1900))];
    return ys.sort((a, b) => b - a);
  }, [entries]);

  const fresh = useCallback((y: number, list: Entry[]) => generateYearSummary(list, y, language, todayIso()), [language]);

  const openYear = useCallback(async (y: number, list: Entry[]) => {
    const settings = await getSettings();
    if (!settings) return;
    setYear(y);
    setSaving('idle');
    let s: Summary | null = null;
    try { s = await loadSavedSummary(settings, String(y)); } catch {}
    setSaved(s);
    const d = s ?? fresh(y, list);
    setDraft(d);
    setDirty(!s);
    loadSlideImages(slideImages(d.slides), settings, images).then(() => setImgVersion(v => v + 1));
  }, [fresh, images]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    (async () => {
      setPhase('loading');
      try {
        const settings = await getSettings();
        if (!settings) throw new Error('settings');
        const [data] = await Promise.all([loadDiary(settings), loadSlideFonts()]);
        if (!alive) return;
        const list = toEntries(data);
        setEntries(list);
        const ys = [...new Set(list.map(e => parseInt(e.date.slice(0, 4), 10)))].filter(Boolean).sort((a, b) => b - a);
        const now = new Date().getFullYear();
        await openYear(ys.includes(now) ? now : ys[0] ?? now, list);
        setImgVersion(v => v + 1);
        setPhase('ready');
      } catch (e) {
        if (!alive) return;
        setError(String((e as Error)?.message ?? e));
        setPhase('error');
      }
    })();
    return () => { alive = false; };
  }, [visible, openYear]);

  const rebuild = async () => {
    if (!draft) return;
    const next = mergeWithPrevious(fresh(year, entries), draft);
    setDraft(next);
    setDirty(true);
    setSaving('idle');
    const settings = await getSettings();
    if (settings) loadSlideImages(slideImages(next.slides), settings, images).then(() => setImgVersion(v => v + 1));
  };

  const save = async () => {
    if (!draft) return;
    const settings = await getSettings();
    if (!settings) return;
    setSaving('saving');
    try {
      const out = { ...draft, generated: todayIso() };
      await saveSummary(settings, out);
      setSaved(out);
      setDraft(out);
      setDirty(false);
      setSaving('saved');
    } catch {
      setSaving('error');
    }
  };

  const updateSlides = (slides: Slide[]) => {
    if (!draft) return;
    setDraft({ ...draft, slides });
    setDirty(true);
    setSaving('idle');
  };

  const visibleSlides = useMemo(() => draft?.slides.filter(s => !s.hidden) ?? [], [draft]);

  const status = saving === 'saving' ? tr(language, 'saving')
    : saving === 'error' ? tr(language, 'saveError')
    : dirty ? (saved ? tr(language, 'changed') : tr(language, 'draft'))
    : tr(language, 'savedAt', { path: summaryPath(String(year)) });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.top}>
          <Pressable onPress={onClose} style={styles.close} accessibilityLabel={t(language, 'common.close')} hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
          <Text style={styles.heading}>{tr(language, 'title')}</Text>
          <View style={{ flex: 1 }} />
          {phase === 'ready' && (
            <View style={styles.segment}>
              {(['play', 'edit'] as const).map(m => (
                <Pressable key={m} onPress={() => setMode(m)} style={[styles.segBtn, mode === m && styles.segOn]}>
                  <Text style={[styles.segText, mode === m && styles.segTextOn]}>{tr(language, m)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {Platform.OS !== 'web' ? (
          <Centered text={tr(language, 'webOnly')} />
        ) : phase === 'loading' ? (
          <View style={styles.center}><ActivityIndicator color="#f6efe2" size="large" /><Text style={styles.muted}>{tr(language, 'loading')}</Text></View>
        ) : phase === 'error' || !draft ? (
          <Centered text={`${tr(language, 'error')}\n${error}`} />
        ) : (
          <>
            <ScrollView horizontal style={styles.years} contentContainerStyle={styles.yearsRow} showsHorizontalScrollIndicator={false}>
              {years.map(y => (
                <Pressable key={y} onPress={() => openYear(y, entries)} style={[styles.chip, y === year && styles.chipOn]}>
                  <Text style={[styles.chipText, y === year && styles.chipTextOn]}>{y}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {mode === 'play' ? (
              <Player key={`${year}-${draft.generated}-${visibleSlides.map(s => s.id).join(',')}`} summary={draft} slides={visibleSlides} images={images} version={imgVersion} />
            ) : (
              <Editor
                slides={draft.slides} images={images} version={imgVersion} onChange={updateSlides}
                status={status} canSave={dirty && saving !== 'saving'} onSave={save} onRebuild={rebuild}
                hasSaved={!!saved}
              />
            )}
          </>
        )}
      </View>
    </Modal>
  );
}

function Centered({ text }: { text: string }) {
  return <View style={styles.center}><Text style={[styles.muted, { textAlign: 'center' }]}>{text}</Text></View>;
}

// ── Просмотр ────────────────────────────────────────────────────────────

function Player({ summary, slides, images, version }: { summary: Summary; slides: Slide[]; images: ImageMap; version: number }) {
  const { language } = useLanguage();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [, setTick] = useState(0);
  const clock = useRef({ start: performance.now(), acc: 0, paused: false });
  const [secs, setSecs] = useState(4);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const time = useCallback(() => {
    const c = clock.current;
    return c.paused ? c.acc : c.acc + (performance.now() - c.start) / 1000;
  }, []);

  const go = useCallback((i: number) => {
    setIndex(Math.max(0, Math.min(slides.length - 1, i)));
    clock.current = { start: performance.now(), acc: 0, paused: false };
  }, [slides.length]);

  const pause = (p: boolean) => {
    const c = clock.current;
    if (p && !c.paused) clock.current = { ...c, acc: time(), paused: true };
    if (!p && c.paused) clock.current = { ...c, start: performance.now(), paused: false };
  };

  // Прогресс-полоски и автоперелистывание
  useEffect(() => {
    const id = setInterval(() => {
      setTick(n => n + 1);
      if (time() >= SLIDE_SECONDS && index < slides.length - 1 && !busy) go(index + 1);
    }, 100);
    return () => clearInterval(id);
  }, [index, slides.length, go, time, busy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, go]);

  const flash = (s: string) => { setToast(s); setTimeout(() => setToast(null), 2600); };

  const slide = slides[index];
  const slideW = Math.max(200, Math.min(width - 24, ((height - 190) * W) / H, 460));
  const last = index === slides.length - 1;

  const share = async () => {
    setBusy(tr(language, 'rendering'));
    try {
      const png = await renderSlidePng(slide, images);
      const r = await shareOrDownload(png, slideFileName(summary, slide, index));
      if (r === 'downloaded') flash(tr(language, 'downloaded'));
    } catch { flash(tr(language, 'exportError')); }
    setBusy(null);
  };

  const zip = async () => {
    setBusy(tr(language, 'zipping', { done: 0, total: slides.length }));
    try {
      const blob = await zipSlides(summary, slides, images, done => setBusy(tr(language, 'zipping', { done, total: slides.length })));
      downloadBlob(blob, `${summary.period}-slides.zip`);
    } catch { flash(tr(language, 'exportError')); }
    setBusy(null);
  };

  const video = async () => {
    setBusy(tr(language, 'encoding', { pct: 0 }));
    try {
      const blob = await makeVideo(slides, images, secs, k => setBusy(tr(language, 'encoding', { pct: Math.round(k * 100) })));
      await shareOrDownload(blob, `${summary.period}-summary.mp4`);
    } catch (e) {
      flash(tr(language, (e as Error)?.message === 'unsupported' ? 'videoUnsupported' : 'exportError'));
    }
    setBusy(null);
  };

  if (!slide) return <Centered text={tr(language, 'empty')} />;
  const progress = Math.min(1, time() / SLIDE_SECONDS);

  return (
    <View style={styles.playerWrap}>
      <View style={[styles.story, { width: slideW, height: (slideW * H) / W }]}>
        <LiveSlide slide={slide} images={images} width={slideW} footer={footerText()} getTime={time} version={version} />
        <View style={styles.bars} pointerEvents="none">
          {slides.map((s, i) => (
            <View key={s.id} style={styles.bar}>
              <View style={[styles.barFill, { width: `${(i < index ? 1 : i === index ? progress : 0) * 100}%` }]} />
            </View>
          ))}
        </View>
        <Pressable
          style={[styles.tap, { left: 0, width: '35%' }]}
          onPress={() => go(index - 1)} onPressIn={() => pause(true)} onPressOut={() => pause(false)}
          delayLongPress={250} onLongPress={() => {}} accessibilityLabel={tr(language, 'prev')}
        />
        <Pressable
          style={[styles.tap, { right: 0, width: '65%' }]}
          onPress={() => go(index + 1)} onPressIn={() => pause(true)} onPressOut={() => pause(false)}
          delayLongPress={250} onLongPress={() => {}} accessibilityLabel={tr(language, 'next')}
        />
        {toast && <View style={styles.toast} pointerEvents="none"><Text style={styles.toastText}>{toast}</Text></View>}
      </View>

      <View style={[styles.actions, { width: slideW }]}>
        {busy ? (
          <View style={styles.busy}><ActivityIndicator color="#f6efe2" /><Text style={styles.muted}>{busy}</Text></View>
        ) : (
          <>
            <Text style={styles.counter}>{index + 1} / {slides.length}</Text>
            <View style={{ flex: 1 }} />
            {last && <Btn label={tr(language, 'zip')} onPress={zip} />}
            {last && videoSupported() && (
              <View style={styles.videoGroup}>
                <Pressable onPress={() => setSecs(s => Math.max(2, s - 0.5))} hitSlop={6} accessibilityLabel="−"><Text style={styles.step}>−</Text></Pressable>
                <Text style={styles.secs}>{tr(language, 'secs', { n: secs })}</Text>
                <Pressable onPress={() => setSecs(s => Math.min(10, s + 0.5))} hitSlop={6} accessibilityLabel="+"><Text style={styles.step}>+</Text></Pressable>
                <Btn label={tr(language, 'video')} onPress={video} />
              </View>
            )}
            <Btn label={tr(language, 'share')} onPress={share} primary />
          </>
        )}
      </View>
    </View>
  );
}

function Btn({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.btn, primary && styles.btnPrimary, disabled && { opacity: 0.4 }]} accessibilityRole="button">
      <Text style={[styles.btnText, primary && styles.btnTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

// ── Настройка ───────────────────────────────────────────────────────────

const ROW = 116;
const webDrag = Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab' } as object) : null;

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

interface EditorProps {
  slides: Slide[];
  images: ImageMap;
  version: number;
  onChange: (s: Slide[]) => void;
  status: string;
  canSave: boolean;
  onSave: () => void;
  onRebuild: () => void;
  hasSaved: boolean;
}

function Editor({ slides, images, version, onChange, status, canSave, onSave, onRebuild, hasSaved }: EditorProps) {
  const { language } = useLanguage();
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const to = drag ? Math.max(0, Math.min(slides.length - 1, drag.from + Math.round(drag.dy / ROW))) : -1;
  const order = drag ? moveItem(slides.map((_, i) => i), drag.from, to) : slides.map((_, i) => i);
  const visibleCount = slides.filter(s => !s.hidden).length;

  const handlers = useRef({ start: (_i: number) => {}, move: (_dy: number) => {}, end: () => {} });
  handlers.current = {
    start: i => setDrag({ from: i, dy: 0 }),
    move: dy => setDrag(d => (d ? { ...d, dy } : d)),
    end: () => {
      setDrag(d => {
        if (d) {
          const target = Math.max(0, Math.min(slides.length - 1, d.from + Math.round(d.dy / ROW)));
          if (target !== d.from) onChange(moveItem(slides, d.from, target));
        }
        return null;
      });
    },
  };

  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.muted, styles.status]}>{status}</Text>
      <View style={styles.editBar}>
        <Btn label={tr(language, 'rebuild')} onPress={onRebuild} />
        <Btn label={tr(language, hasSaved ? 'saveAgain' : 'save')} onPress={onSave} primary disabled={!canSave} />
      </View>
      <Text style={[styles.muted, styles.hint]}>{tr(language, 'editHint', { n: visibleCount, total: slides.length })}</Text>
      <ScrollView contentContainerStyle={styles.editList} scrollEnabled={!drag}>
        <View style={{ height: slides.length * ROW }}>
          {order.map((orig, pos) => {
            const s = slides[orig];
            const dragged = drag?.from === orig;
            const top = dragged ? drag!.from * ROW + drag!.dy : pos * ROW;
            return (
              <View key={s.id} style={[styles.row, { top }, dragged && styles.rowDragged, s.hidden && { opacity: 0.45 }]}>
                <DragHandle index={orig} handlers={handlers} label={tr(language, 'drag')} />
                <StaticSlide slide={s} images={images} width={54} version={version} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowKicker} numberOfLines={1}>{s.kicker}</Text>
                  <Text style={styles.rowTitle} numberOfLines={2}>{s.title ?? [s.big, s.bigUnit].filter(Boolean).join(' ')}</Text>
                </View>
                <Pressable
                  onPress={() => onChange(slides.map((x, i) => (i === orig ? { ...x, hidden: x.hidden ? undefined : true } : x)))}
                  style={[styles.toggle, !s.hidden && styles.toggleOn]}
                  accessibilityRole="switch" accessibilityState={{ checked: !s.hidden }}
                  accessibilityLabel={tr(language, 'include')}
                  hitSlop={6}
                >
                  <View style={[styles.knob, !s.hidden && styles.knobOn]} />
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

function DragHandle({ index, handlers, label }: {
  index: number;
  handlers: React.MutableRefObject<{ start: (i: number) => void; move: (dy: number) => void; end: () => void }>;
  label: string;
}) {
  const idx = useRef(index);
  idx.current = index;
  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => handlers.current.start(idx.current),
    onPanResponderMove: (_, g) => handlers.current.move(g.dy),
    onPanResponderRelease: () => handlers.current.end(),
    onPanResponderTerminate: () => handlers.current.end(),
  })).current;
  return (
    <View {...responder.panHandlers} style={[styles.handle, webDrag]} accessibilityLabel={label}>
      <Text style={styles.handleText}>⠿</Text>
    </View>
  );
}

const INK = '#f6efe2';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14110f' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: INK, fontSize: 22 },
  heading: { color: INK, fontSize: 18, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10, padding: 3 },
  segBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  segOn: { backgroundColor: INK },
  segText: { color: INK, fontSize: 14, fontWeight: '600' },
  segTextOn: { color: '#14110f' },
  years: { flexGrow: 0 },
  yearsRow: { paddingHorizontal: 12, gap: 6, paddingBottom: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  chipOn: { backgroundColor: INK, borderColor: INK },
  chipText: { color: INK, fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: '#14110f' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  muted: { color: '#b9ab97', fontSize: 14 },
  playerWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 12 },
  story: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#2a2018' },
  bars: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#fff' },
  tap: { position: 'absolute', top: 0, bottom: 0 },
  toast: { position: 'absolute', bottom: 16, left: 16, right: 16, backgroundColor: 'rgba(0,0,0,0.8)', borderRadius: 10, padding: 10 },
  toastText: { color: '#fff', fontSize: 13, textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 10 },
  counter: { color: '#b9ab97', fontSize: 13 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  videoGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { color: INK, fontSize: 20, width: 24, textAlign: 'center' },
  secs: { color: INK, fontSize: 13 },
  btn: { borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  btnPrimary: { backgroundColor: INK, borderColor: INK },
  btnText: { color: INK, fontSize: 14, fontWeight: '600' },
  btnTextPrimary: { color: '#14110f' },
  status: { paddingHorizontal: 16, paddingBottom: 6 },
  editBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  hint: { paddingHorizontal: 16, paddingBottom: 8 },
  editList: { paddingHorizontal: 12, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: {
    position: 'absolute', left: 0, right: 0, height: ROW - 10, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingRight: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)',
  },
  rowDragged: { backgroundColor: 'rgba(255,255,255,0.16)', zIndex: 10 },
  rowKicker: { color: '#b9ab97', fontSize: 12 },
  rowTitle: { color: INK, fontSize: 15, fontWeight: '600' },
  handle: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 10 },
  handleText: { color: '#b9ab97', fontSize: 22 },
  toggle: { width: 46, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', padding: 3 },
  toggleOn: { backgroundColor: '#7fbf8f' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 18 }] },
});
