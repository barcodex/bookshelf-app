import { useWindowDimensions } from 'react-native';

// Большой экран (монитор, ноутбук): в строках дневника видны обложки и афиши
export const WIDE_MIN_WIDTH = 1024;

export function useWideScreen(): boolean {
  return useWindowDimensions().width >= WIDE_MIN_WIDTH;
}
