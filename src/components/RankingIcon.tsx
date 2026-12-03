import Svg, { Path } from 'react-native-svg';

interface Props {
  color: string;
  height?: number;
}

const R = 5.4;          // внешний радиус звезды
const r = R * 0.45;     // внутренний
const GAP = 12.6;       // шаг между центрами

// Вершины звезды по кругу, начиная с верхней; 10 точек: внешняя, внутренняя, …
function points(cx: number, cy: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + 36 * i) * Math.PI) / 180;
    const rad = i % 2 ? r : R;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)] as const;
  });
}
const path = (ps: readonly (readonly [number, number])[]) =>
  'M' + ps.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';

// Иконка вкладки «Рейтинг»: две звезды закрашены, третья наполовину. Без слов, читается на любом языке
export default function RankingIcon({ color, height = 14 }: Props) {
  const cy = 6;
  const centers = [6, 6 + GAP, 6 + 2 * GAP];
  const width = centers[2] + 6;
  const last = points(centers[2], cy);
  return (
    <Svg width={(height * width) / 12} height={height} viewBox={`0 0 ${width} 12`}>
      <Path d={path(points(centers[0], cy))} fill={color} stroke={color} strokeWidth={1.1} strokeLinejoin="round" />
      <Path d={path(points(centers[1], cy))} fill={color} stroke={color} strokeWidth={1.1} strokeLinejoin="round" />
      {/* левая половина: от нижней внутренней вершины против часовой до верхней */}
      <Path d={path([...last.slice(5), last[0]])} fill={color} />
      <Path d={path(last)} fill="none" stroke={color} strokeWidth={1.1} strokeLinejoin="round" />
    </Svg>
  );
}
