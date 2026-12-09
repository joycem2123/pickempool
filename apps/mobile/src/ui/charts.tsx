import { teamInfo } from '@pickpool/engine';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { C, F, alpha, luminance, themeMode } from './theme';

/** Progress ring, e.g. picks made this week. */
export function Ring({
  value,
  total,
  size = 88,
  stroke = 9,
  color = C.accent,
  children,
}: {
  value: number;
  total: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = total ? Math.min(1, value / total) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - p)}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
}

/** Weekly points as bars, with the league average as a dashed line per week. */
export function WeeklyBars({
  data,
  height = 120,
}: {
  data: { week: number; points: number; leagueAvg: number; won: boolean; rank?: number }[];
  height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.points, d.leagueAvg)));
  const n = data.length;
  const W = 100;
  const gap = 1.6;
  const bw = (W - gap * (n - 1)) / Math.max(1, n);
  const best = Math.max(...data.map((d) => d.points));
  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.accent} stopOpacity="1" />
            <Stop offset="1" stopColor={C.accent} stopOpacity="0.35" />
          </LinearGradient>
        </Defs>
        {data.map((d, i) => {
          const x = i * (bw + gap);
          const h = (d.points / max) * (height - 6);
          const avgY = height - (d.leagueAvg / max) * (height - 6);
          return (
            <G key={d.week}>
              <Rect x={x} y={height - h} width={bw} height={h} rx={1.2} fill={d.points === best ? 'url(#bar)' : alpha(C.accent, 0.28)} />
              <Line x1={x - 0.3} x2={x + bw + 0.3} y1={avgY} y2={avgY} stroke={C.avgLine} strokeWidth={0.6} />
            </G>
          );
        })}
      </Svg>
      {data.some((d) => d.rank != null) && (
        <View accessibilityLabel={`Weekly finish: ${data.map((d) => `week ${d.week} ${ordinal(d.rank ?? 0)}`).join(', ')}`} style={{ marginTop: 6, gap: 2 }}>
          <View style={{ flexDirection: 'row' }}>
            {data.map((d, i) => (
              <View key={d.week} style={{ width: `${bw}%`, marginRight: i < n - 1 ? `${gap}%` : 0, alignItems: 'center', overflow: 'visible' }}>
                <Text
                  style={{
                    fontFamily: F.semi,
                    fontSize: n > 14 ? 8 : n > 10 ? 9.5 : 11,
                    letterSpacing: n > 10 ? -0.3 : 0,
                    color: d.won ? C.gold : d.rank && d.rank <= 3 ? C.text : C.dim,
                    textAlign: 'center',
                    minWidth: 26,
                  }}>
                  {d.rank ? ordinal(d.rank) : '–'}
                </Text>
              </View>
            ))}
          </View>
          <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.dim }}>Weekly finish (gold = week won)</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.dim }}>Wk {data[0]?.week}</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.dim }}>Wk {data[n - 1]?.week}</Text>
      </View>
    </View>
  );
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st… */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

/** A small line of rank over time, 1 at the top. */
export function RankLine({ ranks, size, height = 40, width = 120 }: { ranks: number[]; size: number; height?: number; width?: number }) {
  if (ranks.length < 2) return null;
  const pts = ranks.map((r, i) => {
    const x = (i / (ranks.length - 1)) * (width - 6) + 3;
    const y = ((r - 1) / Math.max(1, size - 1)) * (height - 6) + 3;
    return [x, y] as const;
  });
  return (
    <Svg width={width} height={height}>
      {pts.slice(1).map(([x, y], i) => (
        <Line key={i} x1={pts[i]![0]} y1={pts[i]![1]} x2={x} y2={y} stroke={C.accent} strokeWidth={2} strokeLinecap="round" />
      ))}
      <Circle cx={pts[pts.length - 1]![0]} cy={pts[pts.length - 1]![1]} r={3.5} fill={C.accent} />
    </Svg>
  );
}

/** Two-sided bar in team colours, e.g. win probability or the league's split. */
export function SplitBar({
  left,
  right,
  leftTeam,
  rightTeam,
  height = 8,
}: {
  left: number;
  right: number;
  leftTeam: string;
  rightTeam: string;
  height?: number;
}) {
  const total = left + right || 1;
  const a = visibleTeamColor(leftTeam);
  const b = visibleTeamColor(rightTeam);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: height, overflow: 'hidden', gap: 2 }}>
      <View style={{ flex: left / total, backgroundColor: a }} />
      <View style={{ flex: right / total, backgroundColor: b }} />
    </View>
  );
}

/** W/L/T markers, oldest first */
export function FormDots({ marks, size = 18, gap = 4 }: { marks: ('W' | 'L' | 'T' | 'P')[]; size?: number; gap?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap }}>
      {marks.map((m, i) => {
        const bg = m === 'W' ? C.winSoft : m === 'L' ? C.lossSoft : C.pushSoft;
        const fg = m === 'W' ? C.win : m === 'L' ? C.loss : C.push;
        return (
          <View key={i} style={{ width: size, height: size, borderRadius: Math.min(5, size / 3), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: size * 0.55, color: fg }}>{m === 'T' ? 'P' : m}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** A team's colour that still shows up on the dark background (its secondary colour if the primary is too dark). */
export function visibleTeamColor(team: string): string {
  const t = teamInfo(team);
  // Dark mode: swap a near-black primary for the secondary. Light mode: swap a very pale one.
  if (themeMode() === 'dark') return luminance(t.color) < 45 ? t.accent : t.color;
  return luminance(t.color) > 200 ? t.accent : t.color;
}
