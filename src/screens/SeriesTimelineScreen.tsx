import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GitHubErrorScreen, GitHubOfflineBanner } from '../components/GitHubErrorView';
import EditSeriesModal from '../components/EditSeriesModal';
import SeriesDetailModal from '../components/SeriesDetailModal';
import SeriesRow from '../components/SeriesRow';
import { TAB_EDGES } from '../components/SectionHeader';
import { useLanguage } from '../context/LanguageContext';
import { useEventCards } from '../hooks/useEventCards';
import { t } from '../services/i18n';
import { seriesCollection } from '../services/seriesService';
import { SeriesFormData } from '../types/series';
import { formatDisplayDate } from '../utils/groupBooks';
import { SeriesSection, buildSeriesSections, seriesSubtitle } from '../utils/groupSeries';
import { colors } from '../utils/theme';
import ShelfToolbar from '../components/ShelfToolbar';
import YearShelf, { useShelvesOn } from '../components/YearShelf';
import YearHeader from '../components/YearHeader';
import { useCollapsedYears } from '../hooks/useCollapsedYears';
import { sectionColor } from '../utils/sections';

export default function SeriesTimelineScreen() {
  const { language } = useLanguage();
  const shelves = useShelvesOn();
  const { isCollapsed, toggle } = useCollapsedYears('series');
  const { items, loading, refreshing, progress, githubError, refresh, forceReload, replaceItem } = useEventCards(seriesCollection);
  const [selected, setSelected] = useState<SeriesFormData | null>(null);
  const [editing, setEditing] = useState<SeriesFormData | null>(null);

  const sections = useMemo(() => buildSeriesSections(items), [items]);

  if (loading) {
    return (
      <SafeAreaView style={styles.center} edges={TAB_EDGES}>
        <ActivityIndicator size="large" />
        {progress && (
          <Text style={styles.progressText}>
            {t(language, 'common.loading')} {progress.current} / {progress.total}
          </Text>
        )}
      </SafeAreaView>
    );
  }

  if (githubError && items.length === 0) {
    return <GitHubErrorScreen error={githubError} onRetry={forceReload} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={TAB_EDGES}>
      {githubError && <GitHubOfflineBanner error={githubError} onRetry={forceReload} />}
      <SectionList<SeriesFormData, SeriesSection>
        sections={sections}
        keyExtractor={item => item.slug}
        stickySectionHeadersEnabled
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        renderSectionHeader={({ section: section }) => (
          <YearHeader
            title={section.kind === 'undated' ? t(language, 'series.undated') : section.year}
            titleStyle={section.kind === 'undated' ? styles.undatedText : undefined}
            collapsed={isCollapsed(section.year)}
            onToggle={() => toggle(section.year)}
            backgroundColor={section.backgroundColor}
            stats={<Text style={styles.yearCount}>{t(language, 'series.count').replace('{count}', section.data.length.toString())}</Text>}
          />
        )}
        renderSectionFooter={({ section }) => (
          <>
            {shelves && !isCollapsed(section.year) && (
              <YearShelf
                color={sectionColor('series')}
                backgroundColor={section.backgroundColor}
                chronological={section.kind === 'year'}
                items={section.data.map(s => ({
                  key: s.slug, folder: seriesCollection.folder, slug: s.slug, image: s.poster,
                  title: s.title, subtitle: seriesSubtitle(s, language),
                  date: s.date_finished, dateLabel: formatDisplayDate(s.date_finished, language),
                  onPress: () => setSelected(s),
                }))}
              />
            )}
            <View style={styles.sectionGap} />
          </>
        )}
        renderItem={({ item, section }) => shelves || isCollapsed(section.year) ? null : (
          <SeriesRow
            item={item}
            date={formatDisplayDate(item.date_finished, language)}
            backgroundColor={section.backgroundColor}
            onPress={() => setSelected(item)}
          />
        )}
        ListEmptyComponent={<Text style={styles.empty}>{t(language, 'series.empty')}</Text>}
        ListHeaderComponent={<ShelfToolbar />}
        contentContainerStyle={styles.listContent}
      />

      {selected && (
        <SeriesDetailModal
          item={selected}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); }}
        />
      )}
      {editing && (
        <EditSeriesModal
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={updated => {
            setEditing(null);
            replaceItem(updated);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.bg },
  progressText: { fontSize: 14, color: colors.textFaint },
  listContent: { paddingBottom: 32 },
  yearHeader: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, gap: 6 },
  yearText: { fontSize: 22, fontWeight: '700', color: colors.text, fontFamily: colors.fontTitle },
  undatedText: { color: colors.textMuted },
  yearCount: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  sectionGap: { height: 20, backgroundColor: colors.bg },
  empty: { textAlign: 'center', marginTop: 40, marginHorizontal: 24, color: colors.textFaint, fontSize: 15 },
});
