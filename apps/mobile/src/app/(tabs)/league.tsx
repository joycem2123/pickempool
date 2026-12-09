import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Share, Text, View } from 'react-native';

import { api } from '@/lib/api';
import { rulesSummary } from '@/lib/rules';
import { useLeagues } from '@/lib/useLeague';
import { Body, Button, Card, Display, Icon, Label, Row, Screen, SectionTitle, Spacer, Tap } from '@/ui/kit';
import { LeagueSelect } from '@/ui/LeagueSelect';
import { YourEntry } from '@/ui/YourEntry';
import { C, F, R, S, alpha, themed } from '@/ui/theme';

export default function LeagueTab() {
  const { list, current, setLeague } = useLeagues();

  if (!current) {
    return (
      <Screen>
        <Display size={40}>League</Display>
        <Body>You&apos;re not in a league yet.</Body>
        <Button label="Create a league" icon="plus" onPress={() => router.push('/new-league')} />
        <Button label="Join with code" icon="link" kind="secondary" onPress={() => router.push('/join-league')} />
      </Screen>
    );
  }
  // Only the people who run the league see the commissioner centre.
  const commish = current.myRole === 'commissioner' || current.myRole === 'co_commissioner';
  const follower = current.myRole === 'follower';

  return (
    <Screen>
      <LeagueSelect list={list} current={current} onChange={setLeague} />

      <View style={{ gap: 4 }}>
        <Label>
          {current.memberCount} player{current.memberCount === 1 ? '' : 's'} · {current.season} season
        </Label>
        <Display size={38}>{current.name}</Display>
      </View>

      {commish && (
        <Tap haptic onPress={() => router.push('/commissioner')} accessibilityLabel="Enter Commissioner Centre">
          <LinearGradient colors={[C.accent, alpha(C.accent, 0.8)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.commish}>
            <View style={[styles.commishIcon, { backgroundColor: alpha(C.accentInk, 0.16) }]}>
              <Icon name="shield" color={C.accentInk} size={28} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.commishEyebrow, { color: alpha(C.accentInk, 0.75) }]}>YOU RUN THIS LEAGUE</Text>
              <Text style={[styles.commishTitle, { color: C.accentInk }]}>Enter Commissioner Centre</Text>
              <Text style={[styles.commishMeta, { color: alpha(C.accentInk, 0.8) }]}>Invites, join requests, dues and rules</Text>
            </View>
            <Icon name="chevronRight" color={C.accentInk} size={22} />
          </LinearGradient>
        </Tap>
      )}

      {follower && (
        <Card style={{ gap: S.md }}>
          <Label>Following</Label>
          <Text style={styles.meta}>You see this league&apos;s standings and picks once each game locks. You aren&apos;t playing in it.</Text>
          <Button small kind="secondary" label="Unfollow league" onPress={() => api.followLeague(current.id, false).then(() => router.replace('/'))} />
        </Card>
      )}

      {!follower && <YourEntry league={current} />}

      {!follower && (
        <Card style={{ gap: S.md }}>
          <Label>Invite code</Label>
          <Row>
            <Text style={styles.code}>{current.inviteCode}</Text>
            <Spacer />
            <Button
              small
              icon="share"
              label="Share"
              onPress={() =>
                Share.share({
                  message: `Join ${current.name} on Laces Out: https://pickpool.expo.app/join-league?code=${current.inviteCode} (code ${current.inviteCode})`,
                })
              }
            />
          </Row>
        </Card>
      )}

      <SectionTitle title="Rules" />
      <Card style={{ gap: S.md }}>
        {rulesSummary(current.rules).map((r) => (
          <Row key={r} gap={S.md} style={{ alignItems: 'flex-start' }}>
            <View style={[styles.ruleDot, { backgroundColor: C.accent }]} />
            <Text style={styles.rule}>{r}</Text>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

const styles = themed(() => ({
  commish: { flexDirection: 'row', alignItems: 'center', gap: S.md, borderRadius: R.lg, padding: S.lg, minHeight: 92 },
  commishIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  commishEyebrow: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1 },
  commishTitle: { fontFamily: F.displayHeavy, fontSize: 24, textTransform: 'uppercase', lineHeight: 26 },
  commishMeta: { fontFamily: F.medium, fontSize: 13 },
  meta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
  code: { fontFamily: F.displayHeavy, fontSize: 36, letterSpacing: 6, color: C.text },
  ruleDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  rule: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.text, flex: 1 },
}));
