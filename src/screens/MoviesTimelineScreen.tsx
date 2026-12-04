import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GitHubErrorScreen, GitHubOfflineBanner } from '../components/GitHubErrorView';
import EditMovieModal from '../components/EditMovieModal';
import MovieDetailModal from '../components/MovieDetailModal';
import MovieRow from '../components/MovieRow';
import { TAB_EDGES } from '../components/SectionHeader';
import { useLanguage } from '../context/LanguageContext';
import { useMovies } from '../hooks/useMovies';
import { t } from '../services/i18n';
import { MovieFormData } from '../types/movie';
import { formatDisplayDate } from '../utils/groupBooks';
import { MovieSection, buildMovieSections } from '../utils/groupMovies';
import { colors } from '../utils/theme';
import ShelfToolbar from '../components/ShelfToolbar';
import YearShelf, { useShelvesOn } from '../components/YearShelf';
import YearHeader from '../components/YearHeader';
import { useCollapsedYears } from '../hooks/useCollapsedYears';
import { sectionColor } from '../utils/sections';
import { moviesCollection } from '../services/moviesService';
import { movieSubtitle } from '../utils/groupMovies';

export default function MoviesTimelineScreen() {
  const { language } = useLanguage();
  const shelves = useShelvesOn();
  const { isCollapsed, toggle } = useCollapsedYears('films');
  const { movies, loading, refreshing, progress, githubError, refresh, forceReload, replaceMovie } = useMovies();
  const [selected, setSelected] = useState<MovieFormData | null>(null);
  const [editing, setEditing] = useState<MovieFormData | null>(null);

  const sections = useMemo(() => buildMovieSections(movies), [movies]);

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

  if (githubError && movies.length === 0) {
    return <GitHubErrorScreen error={githubError} onRetry={forceReload} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={TAB_EDGES}>
      {githubError && <GitHubOfflineBanner error={githubError} onRetry={forceReload} />}
      <SectionList<MovieFormData, MovieSection>
        sections={sections}
        keyExtractor={item => item.slug}
        stickySectionHeadersEnabled
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        renderSectionHeader={({ section: section }) => (
          <YearHeader
            title={section.kind === 'undated' ? t(language, 'movie.undated') : section.year}
            titleStyle={section.kind === 'undated' ? styles.undatedText : undefined}
            collapsed={isCollapsed(section.year)}
            onToggle={() => toggle(section.year)}
            backgroundColor={section.backgroundColor}
            stats={<Text style={styles.yearCount}>{t(language, 'movie.count').replace('{count}', section.data.length.toString())}</Text>}
          />
        )}
        renderSectionFooter={({ section }) => (
          <>
            {shelves && !isCollapsed(section.year) && (
              <YearShelf
                color={sectionColor('films')}
                backgroundColor={section.backgroundColor}
                chronological={section.kind === 'year'}
                items={section.data.map(m => ({
                  key: m.slug, folder: moviesCollection.folder, slug: m.slug, image: m.poster,
                  title: m.title, subtitle: movieSubtitle(m),
                  date: m.date_watched, dateLabel: formatDisplayDate(m.date_watched, language),
                  onPress: () => setSelected(m),
                }))}
              />
            )}
            <View style={styles.sectionGap} />
          </>
        )}
        renderItem={({ item, section }) => shelves || isCollapsed(section.year) ? null : (
          <MovieRow
            movie={item}
            date={formatDisplayDate(item.date_watched, language)}
            backgroundColor={section.backgroundColor}
            onPress={() => setSelected(item)}
          />
        )}
        ListEmptyComponent={<Text style={styles.empty}>{t(language, 'movie.empty')}</Text>}
        ListHeaderComponent={<ShelfToolbar />}
        contentContainerStyle={styles.listContent}
      />

      {selected && (
        <MovieDetailModal
          movie={selected}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); }}
        />
      )}
      {editing && (
        <EditMovieModal
          movie={editing}
          onClose={() => setEditing(null)}
          onSaved={updated => {
            setEditing(null);
            replaceMovie(updated);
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
