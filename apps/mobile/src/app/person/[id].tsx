import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { PersonLeague } from '@/lib/model';
import { useApp } from '@/store/app';
import { Avatar, Body, Button, Card, Chip, Empty, Label, Loading, Row, Screen, Spacer } from '@/ui/kit';
import { C, F, S, themed } from '@/ui/theme';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useLoad(() => api.person(id), [id], 'person');
  const leagues = useLoad(() => api.personLeagues(id), [id], 'personLeagues');
  const [following, setFollowing] = useState<boolean | null>(null);

  if (person.loading) return <Screen><Loading /></Screen>;
  const p = person.data;
  if (!p) return <Screen><Empty icon="people" title="Not found" body="This person isn't on Laces Out anymore." /></Screen>;
  const isFollowing = following ?? p.following;

  return (
    <Screen>
      <Stack.Screen options={{ title: p.name }} />
      <View style={{ alignItems: 'center', gap: S.sm, paddingVertical: S.md }}>
        <Avatar name={p.name} size={76} />
        <Text style={styles.name}>{p.name}</Text>
        {p.username && <Text style={styles.handle}>@{p.username}</Text>}
        <View style={{ width: 180, marginTop: S.sm }}>
          <Button
            label={isFollowing ? 'Following' : 'Follow'}
            kind={isFollowing ? 'secondary' : 'primary'}
            icon={isFollowing ? 'check' : 'personAdd'}
            onPress={async () => {
              await api.follow(p.id, !isFollowing);
              setFollowing(!isFollowing);
            }}
          />
        </View>
      </View>

      <Label>Leagues</Label>
      {leagues.loading ? (
        <Loading />
      ) : leagues.data?.length ? (
        leagues.data.map((l) => <LeagueCard key={l.id} l={l} onChange={leagues.reload} />)
      ) : (
        <Body style={{ textAlign: 'center', paddingVertical: S.lg }}>Not in any leagues this season.</Body>
      )}
    </Screen>
  );
}

function LeagueCard({ l, onChange }: { l: PersonLeague; onChange: () => void }) {
  const setLeague = useApp((s) => s.setLeague);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = (f: () => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await f();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.league}>{l.name}</Text>
          <Text style={styles.meta}>
            {l.mode === 'ats' ? 'Against the spread' : 'Straight-up'} · {l.memberCount} player{l.memberCount === 1 ? '' : 's'} · Commish {l.commissioner}
          </Text>
        </View>
        {l.myStatus === 'member' && <Chip label="YOU'RE IN" tone="green" />}
        {l.myStatus === 'following' && <Chip label="FOLLOWING" tone="blue" />}
        {l.myStatus === 'requested' && <Chip label="REQUESTED" tone="orange" />}
      </Row>
      {error && <Text style={{ color: C.loss, fontFamily: F.medium }}>{error}</Text>}
      {l.myStatus === 'member' ? (
        <Button
          small
          label="Open league"
          kind="secondary"
          onPress={() => {
            setLeague(l.id);
            router.navigate('/standings');
          }}
        />
      ) : (
        <Row gap={S.sm}>
          <View style={{ flex: 1 }}>
            <Button
              small
              kind="secondary"
              disabled={busy}
              label={l.myStatus === 'following' ? 'Unfollow' : 'Follow league'}
              icon={l.myStatus === 'following' ? undefined : 'eye'}
              onPress={act(() => api.followLeague(l.id, l.myStatus !== 'following'))}
            />
          </View>
          <Spacer />
          <View style={{ flex: 1 }}>
            {l.open ? (
              <Button
                small
                disabled={busy || l.myStatus === 'requested'}
                label={l.myStatus === 'requested' ? 'Request sent' : 'Ask to join'}
                icon="personAdd"
                onPress={act(() => api.requestJoin(l.id))}
              />
            ) : (
              <Text style={[styles.meta, { textAlign: 'center' }]}>Closed to new players</Text>
            )}
          </View>
        </Row>
      )}
      {l.myStatus === 'following' && <Body style={{ fontSize: 12 }}>It&apos;s in your league list. You see standings and picks once each game locks.</Body>}
    </Card>
  );
}

const styles = themed(() => ({
  name: { fontFamily: F.displayHeavy, fontSize: 30, color: C.text, textTransform: 'uppercase' },
  handle: { fontFamily: F.medium, fontSize: 14, color: C.dim },
  league: { fontFamily: F.bold, fontSize: 16, color: C.text },
  meta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
}));
