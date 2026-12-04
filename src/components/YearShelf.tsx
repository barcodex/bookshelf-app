import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { ShelfPrefs, useShelfPrefs } from '../hooks/useShelfPrefs';
import { useWideScreen } from '../hooks/useWideScreen';
import { Language, toIntlLocale } from '../services/i18n';
import { imagePath, imageUrl, imagesSupported } from '../services/images';
import { colors } from '../utils/theme';

// Полки по годам: на большом экране каждый год ленты — горизонтальная полка с обложками,
// которую листают вправо (тачпад, колесо с Shift, стрелки по краям).
// На телефоне и в узком окне лента остаётся списком.

export type ShelfItem = {
  key: string;
  folder: string;
  slug: string;
  image: string | undefined;  // имя файла обложки или афиши
  title: string;
  subtitle: string;
  date: string;               // YYYY-MM-DD, YYYY или '' — для подписи месяцев
  dateLabel: string;          // дата для подписи под обложкой и при наведении
  onPress: () => void;
};

const HEIGHTS: Record<ShelfPrefs['size'], number> = { s: 110, m: 170, l: 260 };
const LEDGE = 12;
const LIFT = 8;
const SPINE_LINE = 15;

export function useShelvesOn(): boolean {
  const wide = useWideScreen();
  const { view } = useShelfPrefs();
  return imagesSupported && wide && view === 'shelves';
}

interface Props {
  items: ShelfItem[];
  color: string;              // цвет раздела: корешки карточек без картинки
  backgroundColor: string;    // фон секции года, как у строк списка
  chronological?: boolean;    // годовая полка: порядок по настройке, подписи месяцев
}

export default function YearShelf({ items, color, backgroundColor, chronological = false }: Props) {
  const { language } = useLanguage();
  const prefs = useShelfPrefs();
  const height = HEIGHTS[prefs.size];
  const scroll = useRef<ScrollView>(null);
  const [pos, setPos] = useState({ x: 0, width: 0, content: 0 });

  // Лента приходит свежими вперёд; «январь слева» разворачивает только годовые полки
  const ordered = useMemo(
    () => (chronological && prefs.order === 'oldest' ? [...items].reverse() : items),
    [items, chronological, prefs.order],
  );
  const monthStarts = useMemo(() => {
    const starts = new Set<string>();
    if (!chronological) return starts;
    let last = '';
    for (const item of ordered) {
      const m = item.date.length >= 7 ? item.date.slice(0, 7) : '';
      if (m && m !== last) starts.add(item.key);
      if (m) last = m;
    }
    return starts;
  }, [ordered, chronological]);

  if (items.length === 0) return null;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    setPos({ x: contentOffset.x, width: layoutMeasurement.width, content: contentSize.width });
  };
  const page = (dir: 1 | -1) => {
    scroll.current?.scrollTo({ x: Math.max(0, pos.x + dir * pos.width * 0.8), animated: true });
  };
  const canLeft = pos.x > 4;
  const canRight = pos.width > 0 && pos.x + pos.width < pos.content - 4;
  const under = prefs.captions === 'under';

  return (
    <View style={[styles.wrap, { backgroundColor }]}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator
        onScroll={onScroll}
        onLayout={e => { const w = e.nativeEvent.layout.width; setPos(p => ({ ...p, width: w })); }}
        onContentSizeChange={w => setPos(p => ({ ...p, content: w }))}
        scrollEventThrottle={32}
        contentContainerStyle={[styles.row, { gap: prefs.size === 's' ? 8 : 12 }]}
      >
        {ordered.map(item => (
          <View key={item.key} style={styles.column}>
            <ShelfCover item={item} height={height} color={color} prefs={prefs} />
            <View style={{ height: LEDGE + LIFT }} />
            {chronological && (
              <Text style={[styles.month, !monthStarts.has(item.key) && styles.hidden]} numberOfLines={1}>
                {monthStarts.has(item.key) ? monthName(item.date, language) : ' '}
              </Text>
            )}
            {under && (
              <View style={styles.caption}>
                <Text style={styles.captionTitle} numberOfLines={2}>{item.title}</Text>
                {!!item.dateLabel && <Text style={styles.captionDate} numberOfLines={1}>{item.dateLabel}</Text>}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
      {/* Полка под обложками: тянется на всю ширину, даже если книг на ней мало */}
      <View
        pointerEvents="none"
        style={[
          styles.ledge,
          { top: styles.row.paddingTop + LIFT + height },
          prefs.ledge === 'wood' ? styles.wood : styles.line,
        ]}
      >
        {prefs.ledge === 'wood' && <View style={styles.woodTop} />}
      </View>
      {canLeft && (
        <Pressable style={[styles.arrow, styles.arrowLeft, { top: LIFT + height / 2 - 6 }]} onPress={() => page(-1)}>
          <Text style={styles.arrowText}>‹</Text>
        </Pressable>
      )}
      {canRight && (
        <Pressable style={[styles.arrow, styles.arrowRight, { top: LIFT + height / 2 - 6 }]} onPress={() => page(1)}>
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      )}
    </View>
  );
}

function monthName(date: string, language: Language): string {
  try {
    return new Intl.DateTimeFormat(toIntlLocale(language), { month: 'short' })
      .format(new Date(date.slice(0, 7) + '-01T00:00:00')).replace(/\.$/, '');
  } catch {
    return date.slice(5, 7);
  }
}

// Ширина обложки: «как есть» — по пропорциям картинки (в разумных пределах), «2:3» — как у книги
function ShelfCover({ item, height, color, prefs }: { item: ShelfItem; height: number; color: string; prefs: ShelfPrefs }) {
  const [uri, setUri] = useState<string | null>(null);
  const [aspect, setAspect] = useState(2 / 3);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (!item.image) return;
    let alive = true;
    imageUrl(imagePath(item.folder, item.slug, item.image), item.image)
      .then(u => {
        if (!alive) return;
        setUri(u);
        Image.getSize(u, (w, h) => { if (alive && w && h) setAspect(Math.min(1.5, Math.max(0.5, w / h))); }, () => {});
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [item.folder, item.slug, item.image]);

  const width = !item.image
    ? Math.round(height * 0.26)
    : Math.round(height * (prefs.ratio === 'even' ? 2 / 3 : aspect));

  return (
    <Pressable
      onPress={item.onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      style={[styles.cover, { width, height, transform: [{ translateY: hover ? 0 : LIFT }] }]}
    >
      {item.image ? (
        uri
          ? <Image source={{ uri }} style={styles.coverImage} resizeMode="cover" />
          : <View style={[styles.coverImage, styles.loading]} />
      ) : (
        <View style={[styles.coverImage, { backgroundColor: color }]}>
          {/* Название вдоль корешка: блок длиной в высоту обложки, повёрнутый на 90° */}
          <View
            style={[styles.spineLabel, {
              width: height - 16, left: (width - (height - 16)) / 2, top: (height - SPINE_LINE * 2) / 2,
            }]}
          >
            <Text style={styles.spineText} numberOfLines={2}>{item.title}</Text>
          </View>
        </View>
      )}
      {hover && prefs.captions === 'hover' && (
        <View style={styles.overlay} pointerEvents="none">
          <Text style={styles.overlayTitle} numberOfLines={3}>{item.title}</Text>
          {!!item.subtitle && <Text style={styles.overlayText} numberOfLines={2}>{item.subtitle}</Text>}
          {!!item.dateLabel && <Text style={styles.overlayText} numberOfLines={1}>{item.dateLabel}</Text>}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', paddingHorizontal: 16 },
  row: { paddingTop: 6, paddingBottom: 10, paddingHorizontal: 4, alignItems: 'flex-start' },
  column: { alignItems: 'flex-start' },
  cover: {
    borderRadius: 3, overflow: 'hidden',
    shadowColor: '#3a2410', shadowOpacity: 0.28, shadowRadius: 5, shadowOffset: { width: 0, height: 2 },
    transitionProperty: 'transform', transitionDuration: '150ms',
  } as any,
  coverImage: { width: '100%', height: '100%' },
  loading: { backgroundColor: 'rgba(0,0,0,0.06)' },
  spineLabel: {
    position: 'absolute', height: SPINE_LINE * 2, justifyContent: 'center',
    transform: [{ rotate: '90deg' }],
  },
  spineText: {
    color: '#fff', fontSize: 12, lineHeight: SPINE_LINE, fontWeight: '600', fontFamily: colors.fontTitle, textAlign: 'center',
  },
  overlay: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    padding: 8, gap: 2, backgroundColor: 'rgba(28,18,10,0.82)',
  },
  overlayTitle: { color: '#fff', fontSize: 13, fontWeight: '600', fontFamily: colors.fontTitle },
  overlayText: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  ledge: { position: 'absolute', left: 16, right: 16, height: LEDGE, borderRadius: 2 },
  wood: {
    backgroundColor: '#a8784a',
    shadowColor: '#3c1e0a', shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 4 },
  },
  woodTop: { height: 4, backgroundColor: '#c89a68', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  line: { height: 1, marginTop: LEDGE / 2, backgroundColor: colors.border },
  month: { fontSize: 12, color: colors.textFaint, marginTop: 4, paddingLeft: 5, borderLeftWidth: 1, borderLeftColor: colors.border },
  hidden: { borderLeftColor: 'transparent' },
  caption: { width: 0, minWidth: '100%', marginTop: 6 } as any,
  captionTitle: { fontSize: 12, lineHeight: 15, color: colors.text },
  captionDate: { fontSize: 11, color: colors.textFaint, marginTop: 1 },
  arrow: {
    position: 'absolute', width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  arrowLeft: { left: 6 },
  arrowRight: { right: 6 },
  arrowText: { fontSize: 22, lineHeight: 24, color: colors.text, marginTop: -2 },
});
