import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

// Полки по годам на большом экране: как показывать ленту и обложки.
// Вид, порядок, подписи и размер переключаются прямо над лентой,
// пропорции и вид полки — в настройках («Ещё»). Хранится на устройстве.
export type ShelfPrefs = {
  view: 'shelves' | 'list';
  order: 'newest' | 'oldest';      // новые слева или январь слева
  captions: 'hover' | 'under';     // подпись при наведении или всегда под обложкой
  size: 's' | 'm' | 'l';
  ratio: 'natural' | 'even';       // как есть или все обложки 2:3
  ledge: 'wood' | 'line';
};

export const DEFAULT_SHELF_PREFS: ShelfPrefs = {
  view: 'shelves', order: 'newest', captions: 'hover', size: 'm', ratio: 'natural', ledge: 'wood',
};

const KEY = 'bookshelf_shelf_prefs';
let prefs: ShelfPrefs = DEFAULT_SHELF_PREFS;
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
      prefs = { ...DEFAULT_SHELF_PREFS, ...JSON.parse(raw) };
      emit();
    }
  } catch {}
}

export function setShelfPref<K extends keyof ShelfPrefs>(key: K, value: ShelfPrefs[K]) {
  prefs = { ...prefs, [key]: value };
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useShelfPrefs(): ShelfPrefs {
  useEffect(() => { load(); }, []);
  return useSyncExternalStore(subscribe, () => prefs, () => prefs);
}
