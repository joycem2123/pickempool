import { useState } from 'react';
import { Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useLeagues } from '@/lib/useLeague';
import { useApp } from '@/store/app';
import { Button, Card, Label } from '@/ui/kit';
import { C, F, S, themed } from '@/ui/theme';

/** League invites sent to you in the app, with Join and No thanks. */
export function MyInvites() {
  const invites = useLoad(() => api.myUserInvites(), [], 'myUserInvites');
  const { reload } = useLeagues();
  const setLeague = useApp((s) => s.setLeague);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!invites.data?.length) return null;

  async function answer(leagueId: string, accept: boolean) {
    setBusy(leagueId);
    setError(null);
    try {
      await api.answerUserInvite(leagueId, accept);
      invites.reload();
      if (accept) {
        reload();
        // Joining opens the league; its entry gate asks for a league name and autopick.
        setLeague(leagueId);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {invites.data.map((i) => (
        <Card key={i.leagueId} glow={C.accent}>
          <Label color={C.accent}>You&apos;re invited</Label>
          <Text style={styles.title}>{i.leagueName}</Text>
          <Text style={styles.sub}>
            {i.invitedBy} invited you · {i.memberCount} {i.memberCount === 1 ? 'player' : 'players'}
          </Text>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Join league" disabled={busy === i.leagueId} onPress={() => answer(i.leagueId, true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="No thanks" kind="secondary" disabled={busy === i.leagueId} onPress={() => answer(i.leagueId, false)} />
            </View>
          </View>
          {error && <Text style={{ color: C.loss, fontFamily: F.semi }}>{error}</Text>}
        </Card>
      ))}
    </>
  );
}

const styles = themed(() => ({
  title: { fontSize: 20, fontFamily: F.bold, color: C.text },
  sub: { fontSize: 13, color: C.sub },
}));
