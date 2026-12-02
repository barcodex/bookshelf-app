import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../services/i18n';
import { SeriesFormData } from '../types/series';
import { seriesSubtitle } from '../utils/groupSeries';
import { seriesCollection } from '../services/seriesService';
import { sectionColor } from '../utils/sections';
import { colors } from '../utils/theme';
import RowCover from './RowCover';

interface Props {
  item: SeriesFormData;
  date: string;
  backgroundColor: string;
  onPress: () => void;
}

// Строка сезона сериала в ленте и в результатах поиска
export default function SeriesRow({ item, date, backgroundColor, onPress }: Props) {
  const { language } = useLanguage();
  return (
    <Pressable style={[styles.item, { backgroundColor }]} onPress={onPress}>
      <Text style={[styles.itemDate, !date && styles.itemDateEmpty]}>{date || '—'}</Text>
      <RowCover
        folder={seriesCollection.folder} slug={item.slug} name={item.poster}
        title={item.title} color={sectionColor('series')} narrow="thumb"
      />
      <View style={styles.itemMeta}>
        <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.itemSubtitle} numberOfLines={1}>{seriesSubtitle(item, language)}</Text>
      </View>
      <View style={styles.itemRight}>
        {Math.round(item.rating) > 0 && <Text style={styles.itemRating}>{Math.round(item.rating)}★</Text>}
        {item.abandoned && <Text style={styles.itemAbandoned}>{t(language, 'series.abandonedShort')}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: colors.borderFaint, gap: 14,
  },
  itemDate: { fontSize: 13, color: colors.textFaint, width: 72 },
  itemDateEmpty: { color: colors.textEmpty },
  itemMeta: { flex: 1 },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 2 },
  itemSubtitle: { fontSize: 13, color: colors.textMuted },
  itemRight: { alignItems: 'flex-end', gap: 2 },
  itemRating: { fontSize: 13, color: colors.stars, fontWeight: '600' },
  itemAbandoned: { fontSize: 12, color: colors.textMuted, fontStyle: 'italic' },
});
