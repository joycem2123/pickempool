import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { C } from '@/ui/theme';

type IconName = Parameters<typeof SymbolView>[0]['name'];
const icon = (name: IconName) =>
  function TabIcon({ color }: { color: unknown }) {
    return <SymbolView name={name} tintColor={color as string} size={22} />;
  };

export default function TabsLayout() {
  const me = useLoad(() => api.me(), []);
  if (me.loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ground }}>
        <ActivityIndicator color={C.green} />
      </View>
    );
  }
  if (!me.data) return <Redirect href="/sign-in" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.border },
        tabBarLabelStyle: { fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon({ ios: 'house', android: 'home', web: 'home' }) }} />
      <Tabs.Screen name="picks" options={{ title: 'Picks', tabBarIcon: icon({ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }) }} />
      <Tabs.Screen
        name="standings"
        options={{ title: 'Standings', tabBarIcon: icon({ ios: 'chart.bar', android: 'leaderboard', web: 'leaderboard' }) }}
      />
      <Tabs.Screen name="league" options={{ title: 'League', tabBarIcon: icon({ ios: 'person.3', android: 'groups', web: 'groups' }) }} />
    </Tabs>
  );
}
