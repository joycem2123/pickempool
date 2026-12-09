import { Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useDraft } from '@/store/draft';
import { EntryGate } from '@/ui/EntryGate';
import { LeaveGuard } from '@/ui/LeaveGuard';
import { SiteNav, useWide } from '@/ui/SiteNav';
import { C, F } from '@/ui/theme';

type IconName = Parameters<typeof SymbolView>[0]['name'];
const icon = (name: IconName) =>
  function TabIcon({ color }: { color: unknown }) {
    return <SymbolView name={name} tintColor={color as string} size={22} />;
  };

export default function TabsLayout() {
  const me = useLoad(() => api.me(), [], 'me');
  const wide = useWide();
  if (me.loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }
  if (!me.data) return <Redirect href="/sign-in" />;

  return (
    <>
    <Tabs
      // On a wide web screen the tabs become the website's top navigation.
      tabBar={
        wide
          ? (props) => {
              const active = props.state.routes[props.state.index]?.name;
              return (
                <SiteNav
                  active={active}
                  onNavigate={(name) => {
                    const route = props.state.routes.find((r) => r.name === name);
                    if (!route) return;
                    const e = props.emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!e.defaultPrevented && name !== active) props.navigateToTab(route.key);
                  }}
                />
              );
            }
          : undefined
      }
      screenListeners={({ route }) => ({
        // Leaving Picks with unsubmitted changes: ask first.
        tabPress: (e) => {
          const d = useDraft.getState();
          if (!d.dirty || route.name === 'picks') return;
          e.preventDefault();
          const href = route.name === 'index' ? '/' : `/${route.name}`;
          d.request(() => router.navigate(href as '/'));
        },
      })}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'top' : 'bottom',
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.dim,
        tabBarStyle: { backgroundColor: C.bgRaised, borderTopColor: C.lineSoft },
        tabBarLabelStyle: { fontFamily: F.semi, fontSize: 11 },
        sceneStyle: { backgroundColor: C.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon({ ios: 'house', android: 'home', web: 'home' }) }} />
      <Tabs.Screen name="picks" options={{ title: 'Picks', tabBarIcon: icon({ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }) }} />
      <Tabs.Screen
        name="standings"
        options={{ title: 'Standings', tabBarIcon: icon({ ios: 'chart.bar', android: 'leaderboard', web: 'leaderboard' }) }}
      />
      <Tabs.Screen name="friends" options={{ title: 'Friends', tabBarIcon: icon({ ios: 'person.2', android: 'group_add', web: 'group_add' }) }} />
      <Tabs.Screen name="league" options={{ title: 'League', tabBarIcon: icon({ ios: 'person.3', android: 'groups', web: 'groups' }) }} />
    </Tabs>
    <LeaveGuard />
    <EntryGate />
    </>
  );
}
