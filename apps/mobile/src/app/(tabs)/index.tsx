import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useLeagues } from '@/lib/useLeague';
import { Body, Button, Card, Chip, Eyebrow, H1, Screen } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

function lockLabel(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
}

export default function Home() {
  const me = useLoad(() => api.me(), []);
  const { list, current, setLeague, loading, error } = useLeagues();
  const week = useLoad(() => (current ? api.week(current.id) : Promise.resolve(null)), [current?.id]);

  const w = week.data;
  const myPicks = w ? w.picks.filter((p) => p.userId === me.data?.id).length : 0;
  const nextKickoff = w?.games.find((g) => g.status === 'scheduled')?.kickoff;

  return (
    <Screen>
      {api.demo && (
        <View style={styles.demo}>
          <Text style={styles.demoText}>Demo mode: sample data. Add Supabase keys to .env.local to go live.</Text>
        </View>
      )}
      <View style={{ gap: 2 }}>
        <Eyebrow>{w ? `Week ${w.week} · ${w.season} season` : ' '}</Eyebrow>
        <H1>Hey, {me.data?.name ?? 'there'}</H1>
      </View>

      {w && current && (
        <View style={styles.hero}>
          <Eyebrow color={C.amber}>{w.linesLockedAt ? `LINES LOCKED ${lockLabel(w.linesLockedAt).toUpperCase()}` : `LINES LOCK ${lockLabel(w.linesLockAt).toUpperCase()}`}</Eyebrow>
          <Text style={styles.heroTitle}>
            {myPicks} of {w.games.length} picks made
          </Text>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${(100 * myPicks) / Math.max(1, w.games.length)}%` }]} />
          </View>
          <View style={styles.heroRow}>
            <Text style={{ color: C.navyText, fontSize: 13, flexShrink: 1 }}>
              {nextKickoff ? `Next kickoff ${lockLabel(nextKickoff)}` : 'All games under way'}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/picks')} style={styles.heroButton}>
              <Text style={{ color: C.navy, fontWeight: '700' }}>{myPicks < w.games.length ? 'Finish picks' : 'View picks'}</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.rowBetween}>
        <Text style={styles.h2}>My leagues</Text>
        <Text style={{ color: C.muted }}>{list.length}</Text>
      </View>
      {loading && <Body>Loading…</Body>}
      {error && <Body style={{ color: C.redText }}>{error}</Body>}
      {!loading && !list.length && (
        <Card>
          <Body>You're not in a league yet. Start one for your group, or join with a code from your commissioner.</Body>
        </Card>
      )}
      {list.map((l) => (
        <Pressable
          key={l.id}
          accessibilityRole="button"
          onPress={() => {
            setLeague(l.id);
            router.push('/standings');
          }}>
          <Card style={l.id === current?.id ? { borderColor: C.greenLine } : undefined}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{l.name}</Text>
              <Chip label={l.rules.mode === 'ats' ? (l.rules.noPush ? 'ATS · NO PUSH' : 'ATS') : 'STRAIGHT-UP'} tone={l.rules.mode === 'ats' ? 'green' : 'blue'} />
            </View>
            <Text style={{ color: C.muted, fontSize: 13 }}>
              {l.memberCount} members{l.myRole !== 'member' ? ' · you run this league' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}

      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="+ Create league" onPress={() => router.push('/new-league')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Join with code" kind="secondary" onPress={() => router.push('/join-league')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  demo: { backgroundColor: C.creamSoft, borderRadius: R.md, padding: S.sm, borderWidth: 1, borderColor: '#FED7AA' },
  demoText: { color: C.orangeText, fontSize: 12, fontWeight: '600' },
  hero: { backgroundColor: C.navy, borderRadius: R.xl, padding: 18, gap: 10 },
  heroTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  bar: { height: 8, backgroundColor: C.navyRaised, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.greenBright },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  heroButton: { backgroundColor: C.greenBright, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink },
});
