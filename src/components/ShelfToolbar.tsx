import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { ShelfPrefs, setShelfPref, useShelfPrefs } from '../hooks/useShelfPrefs';
import { useWideScreen } from '../hooks/useWideScreen';
import { t } from '../services/i18n';
import { imagesSupported } from '../services/images';
import { colors } from '../utils/theme';

// Переключатели над лентой на большом экране: полки или список, порядок, подписи, размер
export default function ShelfToolbar() {
  const { language } = useLanguage();
  const prefs = useShelfPrefs();
  const wide = useWideScreen();
  if (!imagesSupported || !wide) return null;
  const shelves = prefs.view === 'shelves';

  return (
    <View style={styles.bar}>
      <Group<'view'> k="view" value={prefs.view} options={[['shelves', t(language, 'shelf.shelves')], ['list', t(language, 'shelf.list')]]} />
      {shelves && (
        <>
          <Group<'order'> k="order" value={prefs.order} options={[['newest', t(language, 'shelf.newest')], ['oldest', t(language, 'shelf.oldest')]]} />
          <Group<'captions'> k="captions" value={prefs.captions} options={[['hover', t(language, 'shelf.onHover')], ['under', t(language, 'shelf.underCover')]]} />
          <Group<'size'> k="size" value={prefs.size} options={[['s', 'S'], ['m', 'M'], ['l', 'L']]} />
        </>
      )}
    </View>
  );
}

function Group<K extends keyof ShelfPrefs>({ k, value, options }: { k: K; value: ShelfPrefs[K]; options: [ShelfPrefs[K], string][] }) {
  return (
    <View style={styles.group}>
      {options.map(([v, label], i) => {
        const active = v === value;
        return (
          <Pressable
            key={String(v)}
            onPress={() => setShelfPref(k, v)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.seg, i > 0 && styles.segBorder, active && styles.segActive]}
          >
            <Text style={[styles.segText, active && styles.segTextActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  group: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.bgInput },
  seg: { paddingHorizontal: 11, paddingVertical: 6 },
  segBorder: { borderLeftWidth: 1, borderLeftColor: colors.border },
  segActive: { backgroundColor: colors.accent },
  segText: { fontSize: 13, color: colors.text },
  segTextActive: { color: colors.bg, fontWeight: '600' },
});
