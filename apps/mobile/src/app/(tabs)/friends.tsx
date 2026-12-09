import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { Person } from '@/lib/model';
import { Avatar, Body, Button, Display, Empty, Icon, Label, Loading, Screen, Tap } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

export default function Friends() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ q: string; people: Person[] } | null>(null);
  const following = useLoad(() => api.following(), [], 'following');

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      api.searchPeople(term).then((people) => live && setResults({ q: term, people }), () => {});
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const term = q.trim();
  const searching = term.length >= 2;
  const people = searching && results?.q === term ? results.people : null;

  async function toggle(p: Person) {
    await api.follow(p.id, !p.following);
    setResults((r) => (r ? { ...r, people: r.people.map((x) => (x.id === p.id ? { ...x, following: !p.following } : x)) } : r));
    following.reload();
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Label>Your pick&apos;em circle</Label>
        <Display size={40}>Friends</Display>
      </View>
      <Body style={{ color: C.sub }}>Find people by name or username. Follow them to see their leagues, follow along, or ask to join.</Body>

      <View style={styles.search}>
        <Icon name="search" size={16} color={C.dim} />
        <TextInput
          accessibilityLabel="Search people"
          value={q}
          onChangeText={setQ}
          placeholder="Search name or @username"
          placeholderTextColor={C.dim}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
      </View>

      {searching ? (
        people == null ? (
          <Loading label="Searching" />
        ) : people.length ? (
          people.map((p) => <PersonRow key={p.id} p={p} onToggle={() => toggle(p)} />)
        ) : (
          <Body style={{ textAlign: 'center', paddingVertical: S.lg }}>No one matches “{term}”.</Body>
        )
      ) : (
        <>
          <Label style={{ marginTop: S.sm }}>Following</Label>
          {following.loading ? (
            <Loading />
          ) : following.data?.length ? (
            following.data.map((p) => (
              <PersonRow
                key={p.id}
                p={p}
                onToggle={async () => {
                  await api.follow(p.id, false);
                  following.reload();
                }}
              />
            ))
          ) : (
            <Empty icon="people" title="No one yet" body="Search above to find the people you play with. Next season you can invite them back in a tap." />
          )}
        </>
      )}
    </Screen>
  );
}

function PersonRow({ p, onToggle }: { p: Person; onToggle: () => void }) {
  return (
    <Tap onPress={() => router.push({ pathname: '/person/[id]', params: { id: p.id } })} accessibilityLabel={`${p.name}, view profile`} style={styles.row}>
      <Avatar name={p.name} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {p.name}
        </Text>
        {p.username && <Text style={styles.handle}>@{p.username}</Text>}
      </View>
      <Button small label={p.following ? 'Following' : 'Follow'} kind={p.following ? 'secondary' : 'primary'} onPress={onToggle} />
    </Tap>
  );
}

const styles = themed(() => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: S.sm, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: S.md, backgroundColor: C.card },
  input: { flex: 1, height: 46, fontSize: 16, color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, padding: S.md },
  name: { fontFamily: F.bold, fontSize: 15, color: C.text },
  handle: { fontFamily: F.medium, fontSize: 12, color: C.dim },
}));
