import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { F } from '@/ui/theme';

/** Laces Out brand colours: football leather and white laces. */
export const BRAND = { leather: '#7A3B1C', lace: '#FFFFFF' };

/** The laces mark: four stitches over one seam. */
export function LacesMark({ size = 40, color = BRAND.lace }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={(size * 48) / 70} viewBox="0 0 70 48" aria-hidden>
      <Rect x={4} y={20} width={62} height={7} rx={3.5} fill={color} />
      {[10, 24, 38, 52].map((x) => (
        <Rect key={x} x={x} y={8} width={7} height={31} rx={3.5} fill={color} />
      ))}
    </Svg>
  );
}

/** White laces and "laces out" in the brand font, side by side (put it on leather). */
export function Lockup({ size }: { size: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.32 }}>
      <LacesMark size={size * 1.4} />
      <Text style={{ fontFamily: F.brand, fontSize: size, lineHeight: size * 1.15, color: BRAND.lace, letterSpacing: -size * 0.02 }}>laces out</Text>
    </View>
  );
}

/** The brand banner: the lockup on a leather tile, as in the logo design. */
export function LogoBanner({ size = 40, height, style }: { size?: number; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Laces Out"
      style={[{ backgroundColor: BRAND.leather, borderRadius: 20, height: height ?? size * 3, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Lockup size={size} />
    </View>
  );
}

/** A compact leather pill with the lockup, for headers. */
export function LogoPill({ size = 18 }: { size?: number }) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Laces Out"
      style={{ backgroundColor: BRAND.leather, borderRadius: 999, paddingVertical: size * 0.45, paddingHorizontal: size * 0.8, alignSelf: 'flex-start' }}>
      <Lockup size={size} />
    </View>
  );
}
