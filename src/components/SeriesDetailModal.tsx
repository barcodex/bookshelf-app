import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../context/LanguageContext';
import { Language, t, toIntlLocale } from '../services/i18n';
import { SeriesFormData } from '../types/series';
import { seasonLabel } from '../utils/groupSeries';
import { isYearOnly } from '../utils/groupBooks';
import { imagesSupported } from '../services/images';
import { seriesCollection } from '../services/seriesService';
import ImageViewer from './ImageViewer';
import MarkdownText from './MarkdownText';
import RepoImage from './RepoImage';
import StarRating from './StarRating';

interface Props {
  item: SeriesFormData;
  onClose: () => void;
  onEdit?: () => void;
}

const formatDate = (iso: string, language: Language) =>
  isYearOnly(iso)
    ? iso
    : new Intl.DateTimeFormat(toIntlLocale(language), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(iso + 'T00:00:00'));

function Row({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export default function SeriesDetailModal({ item, onClose, onEdit }: Props) {
  const navigation = useNavigation<any>();
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const [viewer, setViewer] = useState(false);
  const folder = seriesCollection.folder;

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.director}>
              {[seasonLabel(item, language), item.creator].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.headerActions}>
            {onEdit && (
              <Pressable style={styles.editBtn} onPress={onEdit}>
                <Text style={styles.editBtnText}>{t(language, 'common.edit')}</Text>
              </Pressable>
            )}
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.top}>
            {imagesSupported && !!item.poster && (
              <RepoImage
                folder={folder} slug={item.slug} name={item.poster} style={styles.poster}
                onPress={() => setViewer(true)}
              />
            )}
            <View style={styles.topRows}>
          {!!item.original_title && item.original_title !== item.title && (
            <Row label={t(language, 'series.originalTitle')} value={item.original_title} />
          )}
          <Row label={t(language, 'series.year')} value={item.year} />
          {!!item.date_started && (
            <Row label={t(language, 'series.dateStarted')} value={formatDate(item.date_started, language)} />
          )}
          {!!item.date_finished && (
            <Row label={t(language, 'series.dateFinished')} value={formatDate(item.date_finished, language)} />
          )}
          <Row label={t(language, 'series.whereWatched')} value={item.where_watched} />
          {(item.rating > 0 || item.abandoned) && (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t(language, 'series.rating')}</Text>
              <View style={styles.ratingValue}>
                {item.rating > 0 && <StarRating value={item.rating} size="sm" exact />}
                {item.abandoned && <Text style={styles.abandoned}>{t(language, 'series.abandoned')}</Text>}
              </View>
            </View>
          )}
            </View>
          </View>
          {item.tags.length > 0 && (
            <View style={styles.tagsRow}>
              {item.tags.map(tag => (
                <Pressable
                  key={tag}
                  style={styles.tag}
                  onPress={() => {
                    onClose();
                    navigation.navigate('Search', { tag });
                  }}
                >
                  <Text style={styles.tagText}>{tag}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!item.imdb && (
            <Pressable
              style={styles.imdbBtn}
              onPress={() => Linking.openURL(item.imdb)}
              accessibilityRole="link"
            >
              <Text style={styles.imdbBtnText}>{t(language, 'series.openImdb')} ↗</Text>
            </Pressable>
          )}

          {item.summary ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t(language, 'series.summary')}</Text>
              <MarkdownText text={item.summary} />
            </View>
          ) : null}

          {item.review ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t(language, 'series.review')}</Text>
              <MarkdownText text={item.review} />
            </View>
          ) : null}
        </ScrollView>
      </View>
      {viewer && (
        <ImageViewer folder={folder} slug={item.slug} names={[item.poster]} index={0} onClose={() => setViewer(false)} />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 20,
    paddingTop: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    gap: 12,
  },
  headerText: { flex: 1 },
  title: { fontSize: 20, fontWeight: '700', color: '#111', marginBottom: 4 },
  director: { fontSize: 15, color: '#555' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#111',
  },
  editBtnText: { fontSize: 13, color: '#fff', fontWeight: '600' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: { fontSize: 14, color: '#555' },
  content: { padding: 20, gap: 12 },
  top: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  topRows: { flex: 1, gap: 12 },
  poster: { width: 120, height: 180, borderRadius: 6 },
  row: { flexDirection: 'row', gap: 12 },
  rowLabel: { width: 140, fontSize: 14, color: '#888' },
  rowValue: { flex: 1, fontSize: 14, color: '#111' },
  ratingValue: { flex: 1, gap: 4 },
  abandoned: { fontSize: 14, color: '#8a5a00', fontWeight: '600' },
  section: { paddingTop: 8, gap: 6 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    backgroundColor: '#f0f0f0',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  tagText: { fontSize: 13, color: '#444', fontWeight: '500' },
  imdbBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f5c518',
  },
  imdbBtnText: { fontSize: 14, color: '#111', fontWeight: '700' },
});
