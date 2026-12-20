import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../services/i18n';
import { GitHubError, ensureBooksFolder, validateAccess } from '../services/github';
import { Settings } from '../services/storage';

interface Props {
  // fresh — папки books не было: репозиторий новый, можно предложить стартовый набор
  onComplete: (settings: Settings, fresh: boolean) => void | Promise<void>;
}

function normalizeRepo(input: string): string {
  const match = input.match(/github\.com[:/]([^/\s]+\/[^/\s.]+)/);
  if (match) return match[1].replace(/\.git$/, '');
  if (/^[^/\s]+\/[^/\s]+$/.test(input)) return input;
  return input.trim();
}

function setupErrorKey(e: unknown, step: 'read' | 'write'): string {
  if (!(e instanceof GitHubError)) return 'setup.connectionError';
  if (e.type === 'network') return 'setup.errorNetwork';
  if (step === 'write' && (e.type === 'auth' || e.type === 'not_found')) return 'setup.errorWrite';
  if (e.status === 401) return 'setup.errorToken';
  if (e.type === 'not_found') return 'setup.errorRepo';
  return 'setup.connectionError';
}

export default function SetupScreen({ onComplete }: Props) {
  const { language } = useLanguage();
  const [repo, setRepo] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleConnect = async () => {
    setError('');
    const normalized = normalizeRepo(repo);
    if (!normalized || !token.trim()) {
      setError(t(language, 'setup.fillBoth'));
      return;
    }
    setLoading(true);
    // Какая ошибка показывается, зависит от шага: при чтении репозитория 401/404 — это
    // токен или адрес, а отказ при первой записи значит, что у токена нет прав на запись
    let step: 'read' | 'write' = 'read';
    try {
      const base: Settings = { repo: normalized, token: token.trim() };
      const info = await validateAccess(base);
      const settings: Settings = { ...base, branch: info.default_branch || 'main' };
      if (info.permissions?.push === false) {
        setError(t(language, 'setup.errorWrite'));
        return;
      }
      step = 'write';
      const fresh = await ensureBooksFolder(settings);
      await onComplete(settings, fresh);
    } catch (e) {
      console.log('[SetupScreen] Connection error:', e);
      setError(t(language, setupErrorKey(e, step)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.title}>{t(language, 'setup.appName')}</Text>
          <Text style={styles.subtitle}>
            {t(language, 'setup.subtitle')}
          </Text>
        </View>

        <View style={styles.form}>
          <View style={styles.field}>
            <Text style={styles.label}>{t(language, 'setup.repo')}</Text>
            <TextInput
              style={styles.input}
              value={repo}
              onChangeText={setRepo}
              placeholder={t(language, 'setup.repoPlaceholder')}
              placeholderTextColor="#aaa"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t(language, 'setup.token')}</Text>
            <TextInput
              style={styles.input}
              value={token}
              onChangeText={setToken}
              placeholder={t(language, 'setup.tokenPlaceholder')}
              placeholderTextColor="#aaa"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <Text style={styles.hint}>
              {t(language, 'setup.tokenHint')}
            </Text>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleConnect}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonLabel}>{t(language, 'setup.connect')}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { flex: 1, justifyContent: 'center', padding: 24 },
  header: { marginBottom: 40 },
  title: { fontSize: 28, fontWeight: '700', color: '#111', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#666', lineHeight: 22 },
  form: { gap: 20 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#555', textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111',
    backgroundColor: '#fafafa',
  },
  hint: { fontSize: 12, color: '#999', lineHeight: 18 },
  error: { fontSize: 14, color: '#c00' },
  button: {
    backgroundColor: '#111',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
