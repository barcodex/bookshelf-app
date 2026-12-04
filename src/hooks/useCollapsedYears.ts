import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

// Какие годы ленты свёрнуты в полоску: по разделам («books», «films», …) — ключи секций
// («2026», «undated», «reading», «abandoned») со значением true (свёрнут) или false.
// Это состояние интерфейса, хранится на устройстве и переживает переход между разделами
// и перезагрузку страницы. Пишется сразу при сворачивании, чтобы ничего не потерять.
type UiState = Record<string, Record<string, boolean>>;

const KEY = 'bookshelf_collapsed_years';
let state: UiState = {};
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(l => l());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      state = { ...JSON.parse(raw), ...state };
      emit();
    }
  } catch {}
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// collapsedByDefault — секции, свёрнутые, пока их ни разу не открывали (например, «Брошенные»)
export function useCollapsedYears(section: string, collapsedByDefault: string[] = []) {
  useEffect(() => { load(); }, []);
  const mine = useSyncExternalStore(subscribe, () => state[section], () => state[section]);

  const isCollapsed = useCallback(
    (key: string) => mine?.[key] ?? collapsedByDefault.includes(key),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mine, collapsedByDefault.join('|')],
  );

  const toggle = useCallback((key: string) => {
    const current = state[section]?.[key] ?? collapsedByDefault.includes(key);
    state = { ...state, [section]: { ...state[section], [key]: !current } };
    emit();
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, collapsedByDefault.join('|')]);

  return { isCollapsed, toggle };
}
