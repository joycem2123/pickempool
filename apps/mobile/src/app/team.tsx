import { TEAMS, type TeamInfo } from '@pickpool/engine';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useApp } from '@/store/app';
import { visibleTeamColor } from '@/ui/charts';
import { Body, Button, Display, Icon, Label, Screen, Tap, TeamBadge, success } from '@/ui/kit';
import { C, F, R, S, alpha } from '@/ui/theme';

const DIVISIONS = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];

/** Choose a favourite team; its colours become the app's theme. */
export default function TeamPicker() {
  const team = useApp((s) => s.favoriteTeam);
  const setTeam = useApp((s) => s.setFavoriteTeam);
  const all = Object.values(TEAMS);

  function choose(t: TeamInfo | null) {
    success();
    setTeam(t?.code ?? null);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <Label color={C.accent}>Make it yours</Label>
        <Display size={36}>Who do you root for?</Display>
        <Body>Your team’s colours become the colours of PickPool. You can change it any time.</Body>
      </View>

      {DIVISIONS.map((d) => {
        const [conf, div] = d.split(' ');
        const teams = all.filter((t) => t.conference === conf && t.division === div);
        return (
          <View key={d} style={{ gap: S.sm }}>
            <Label>{d}</Label>
            <View style={styles.grid}>
              {teams.map((t) => {
                const on = team === t.code;
                const glow = visibleTeamColor(t.code);
                return (
                  <Tap
                    key={t.code}
                    onPress={() => choose(t)}
                    accessibilityLabel={`${t.market} ${t.nickname}`}
                    accessibilityState={{ selected: on }}
                    style={[styles.team, on && { borderColor: glow, backgroundColor: alpha(glow, 0.15) }]}>
                    <TeamBadge team={t.code} size={44} />
                    <Text style={styles.nick} numberOfLines={1}>
                      {t.nickname}
                    </Text>
                    {on && (
                      <View style={[styles.check, { backgroundColor: glow }]}>
                        <Icon name="check" size={11} color="#fff" />
                      </View>
                    )}
                  </Tap>
                );
              })}
            </View>
          </View>
        );
      })}

      {team && <Button label="Use PickPool's colours instead" kind="secondary" onPress={() => choose(null)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: S.sm },
  team: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.lg,
  },
  nick: { fontFamily: F.semi, fontSize: 12, color: C.text, maxWidth: '92%' },
  check: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
