import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { teamInfo } from '@pickpool/engine';

import { api, useLoad } from '@/lib/api';
import { useApp } from '@/store/app';
import { Avatar, Icon } from '@/ui/kit';
import { SITE_WIDTH } from '@/ui/layout';
import { BRAND, Lockup } from '@/ui/Logo';
import { C, F, S } from '@/ui/theme';

export { SITE_WIDTH, useWide } from '@/ui/layout';

export const SITE_LINKS = [
  { name: 'index', href: '/', label: 'Home' },
  { name: 'picks', href: '/picks', label: 'Picks' },
  { name: 'standings', href: '/standings', label: 'Standings' },
  { name: 'friends', href: '/friends', label: 'Friends' },
  { name: 'league', href: '/league', label: 'League' },
] as const;

/** The website's top navigation: logo, page links, and your account on the right. */
export function SiteNav({ active, onNavigate }: { active?: string; onNavigate: (name: string, href: string) => void }) {
  const me = useLoad(() => api.me(), [], 'me');
  const favorite = useApp((s) => s.favoriteTeam);
  return (
    <View style={{ backgroundColor: BRAND.leather }}>
      <View style={{ width: '100%', maxWidth: SITE_WIDTH, alignSelf: 'center', paddingHorizontal: S.xxl, height: 68, flexDirection: 'row', alignItems: 'center', gap: S.xxl }}>
        <Pressable onPress={() => onNavigate('index', '/')} accessibilityRole="link" accessibilityLabel="Laces Out home">
          <Lockup size={24} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'stretch', height: '100%', gap: S.xs, flex: 1 }}>
          {SITE_LINKS.map((l) => (
            <NavLink key={l.name} label={l.label} active={active === l.name} onPress={() => onNavigate(l.name, l.href)} />
          ))}
        </View>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" accessibilityLabel="Settings" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <Icon name="gear" color="rgba(255,255,255,0.8)" size={18} />
          <Text style={{ fontFamily: F.semi, fontSize: 14, color: 'rgba(255,255,255,0.8)' }}>Settings</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/team')} accessibilityRole="link" accessibilityLabel="Choose your team">
          <Avatar name={me.data?.name ?? '?'} size={36} ring={BRAND.lace} color={favorite ? teamInfo(favorite).color : undefined} />
        </Pressable>
      </View>
    </View>
  );
}

function NavLink({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      style={{ justifyContent: 'center', paddingHorizontal: S.md, borderBottomWidth: 3, borderBottomColor: active ? BRAND.lace : 'transparent', borderTopWidth: 3, borderTopColor: 'transparent' }}>
      <Text style={{ fontFamily: active ? F.bold : F.semi, fontSize: 15, color: active || hover ? BRAND.lace : 'rgba(255,255,255,0.72)' }}>{label}</Text>
    </Pressable>
  );
}

/** For pages outside the main sections: the site nav, then a back link and the page title. */
export function SiteHeader({ title, canGoBack }: { title?: string; canGoBack?: boolean }) {
  return (
    <View>
      <SiteNav onNavigate={(_, href) => router.navigate(href as '/')} />
      <View style={{ width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: S.xxl, paddingTop: S.xl, gap: S.xs }}>
        {canGoBack && (
          <Pressable onPress={() => router.back()} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
            <Icon name="chevronLeft" size={14} color={BRAND.leather} />
            <Text style={{ fontFamily: F.semi, fontSize: 14, color: BRAND.leather }}>Back</Text>
          </Pressable>
        )}
        {title ? <Text style={{ fontFamily: F.displayHeavy, fontSize: 36, textTransform: 'uppercase', color: C.text }}>{title}</Text> : null}
      </View>
    </View>
  );
}
