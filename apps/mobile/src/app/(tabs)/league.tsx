import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { api } from '@/lib/api';
import { rulesSummary } from '@/lib/rules';
import { useLeagues } from '@/lib/useLeague';
import { Body, Button, Card, Chip, Eyebrow, H1, Screen } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function LeagueTab() {
  const { list, current, setLeague } = useLeagues();
  if (!current) {
    return (
      <Screen>
        <H1>League</H1>
        <Button label="+ Create league" onPress={() => router.push('/new-league')} />
        <Button label="Join with code" kind="secondary" onPress={() => router.push('/join-league')} />
      </Screen>
    );
  }
  const commish = current.myRole !== 'member';
  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Eyebrow>{current.memberCount} members</Eyebrow>
        <H1>{current.name}</H1>
      </View>

      {commish && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/commissioner')} style={styles.commish}>
          <Eyebrow color={C.amber}>COMMISSIONER CENTRE</Eyebrow>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Invites, dues and league rules</Text>
          <Text style={{ color: C.navyText, fontSize: 13 }}>Import emails, send personal invites, tick off who has paid you.</Text>
        </Pressable>
      )}

      <Card>
        <Text style={styles.h2}>Invite code</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.code}>{current.inviteCode}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => Share.share({ message: `Join ${current.name} on PickPool with code ${current.inviteCode}` })}>
            <Text style={{ color: C.green, fontWeight: '700' }}>Share</Text>
          </Pressable>
        </View>
      </Card>

      <Card>
        <Text style={styles.h2}>Rules</Text>
        {rulesSummary(current.rules).map((r) => (
          <Body key={r}>• {r}</Body>
        ))}
      </Card>

      {list.length > 1 && (
        <Card>
          <Text style={styles.h2}>Switch league</Text>
          {list.map((l) => (
            <Pressable key={l.id} accessibilityRole="button" onPress={() => setLeague(l.id)} style={[styles.rowBetween, { minHeight: 44 }]}>
              <Text style={{ fontSize: 15, fontWeight: l.id === current.id ? '700' : '500', color: C.ink }}>{l.name}</Text>
              {l.id === current.id && <Chip label="SHOWING" />}
            </Pressable>
          ))}
        </Card>
      )}

      {!api.demo && <Button label="Sign out" kind="secondary" onPress={() => api.signOut().then(() => router.replace('/sign-in'))} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  commish: { backgroundColor: C.navy, borderRadius: 16, padding: S.lg, gap: 4 },
  h2: { fontSize: 16, fontWeight: '700', color: C.ink },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 4, color: C.ink },
});
