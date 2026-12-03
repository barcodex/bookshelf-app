import Svg, { Path, Rect } from 'react-native-svg';

export type RankingIconVariant = 'podium' | 'trophy' | 'starSort';

interface Props {
  color: string;
  size?: number;
  variant?: RankingIconVariant;
}

const STAR = 'M12 1.8l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z';

// Иконка вкладки «Рейтинг» (лестница рейтинга): без слов, чтобы читалась на любом языке
export default function RankingIcon({ color, size = 24, variant = 'podium' }: Props) {
  return (
    <Svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"
    >
      {variant === 'podium' && (
        <>
          <Path d={STAR} fill={color} strokeWidth={1.2} />
          <Rect x={8.5} y={11.5} width={7} height={10} rx={0.8} />
          <Path d="M8.5 15H3.3a.8.8 0 0 0-.8.8v5.7h6M15.5 17.5h5.2a.8.8 0 0 1 .8.8v3.2h-6" />
        </>
      )}
      {variant === 'trophy' && (
        <>
          <Path d="M7 3.5h10v5.5a5 5 0 0 1-10 0z" />
          <Path d="M7 5.5H4.2a.7.7 0 0 0-.7.8c.3 2.3 1.7 3.9 3.9 4.2M17 5.5h2.8a.7.7 0 0 1 .7.8c-.3 2.3-1.7 3.9-3.9 4.2" />
          <Path d="M12 14v3.5M8 20.5h8M9.5 17.5h5v3h-5z" />
        </>
      )}
      {variant === 'starSort' && (
        <>
          <Path d="M8.5 5l2 4.1 4.5.6-3.3 3.1.8 4.5-4-2.1-4 2.1.8-4.5L2 9.7l4.5-.6z" />
          <Path d="M19 3.5v17M16.3 6.2 19 3.5l2.7 2.7M16.3 17.8 19 20.5l2.7-2.7" />
        </>
      )}
    </Svg>
  );
}
