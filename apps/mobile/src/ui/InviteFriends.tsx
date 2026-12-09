import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { Person } from '@/lib/model';
import { Avatar, Body, Button, Card, Chip, Icon, Tap } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

/**
 * Invite people already on Laces Out: search anyone by name or username, or tick friends
 * (people you follow) from the list at the bottom. They get the invite on their Home screen.
 */
export function InviteFriends({ leagueId }: { leagueId: string }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Record<string, Person>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const friends = useLoad(() => api.following(), [], 'following');
  const pending = useLoad(() => api.pendingUserInvites(leagueId), [leagueId], 'pendingUserInvites');
  const results = useLoad(() => api.searchPeople(q), [q], 'searchPeople');
  const pendingIds = new Set((pending.data ?? []).map((p) => p.id));
  const dues = useLoad(() => api.dues(leagueId), [leagueId], 'dues');
  const members = new Set((dues.data ?? []).map((d) => d.userId));
  const count = Object.keys(picked).length;

  const toggle = (p: Person) =>
    setPicked((cur) => {
      const next = { ...cur };
      if (next[p.id]) delete next[p.id];
      else next[p.id] = p;
      return next;
    });

  async function invite() {
    setBusy(true);
    setMsg(null);
    try {
      const n = await api.inviteUsers(leagueId, Object.keys(picked));
      setMsg(`${n} invite${n === 1 ? '' : 's'} sent. They'll see it on their Home screen.`);
      setPicked({});
      pending.reload();
    } catch (e) {
      setMsg(`Not sent: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const row = (p: Person) => {
    const state = members.has(p.id) ? 'IN LEAGUE' : pendingIds.has(p.id) ? 'INVITED' : null;
    const on = !!picked[p.id];
    return (
      <Tap
        key={p.id}
        accessibilityLabel={`Invite ${p.name}`}
        accessibilityState={{ checked: on, disabled: !!state }}
        disabled={!!state}
        onPress={() => toggle(p)}
        style={styles.person}>
        <Avatar name={p.name} size={32} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {p.name}
          </Text>
          {p.username && <Text style={styles.sub}>@{p.username}</Text>}
        </View>
        {state ? (
          <Chip label={state} tone={state === 'IN LEAGUE' ? 'green' : 'gray'} />
        ) : (
          <View style={[styles.check, on && styles.checkOn]}>{on && <Icon name="check" size={14} color={C.accentInk} />}</View>
        )}
      </Tap>
    );
  };

  const found = q.trim().length >= 2 ? (results.data ?? []) : [];
  return (
    <Card>
      <Text style={styles.h2}>Invite people on Laces Out</Text>
      <Body style={{ fontSize: 13 }}>No email needed. They get the invite in the app and join with one tap.</Body>
      <View style={styles.search}>
        <Icon name="search" size={16} color={C.sub} />
        <TextInput
          accessibilityLabel="Search people"
          value={q}
          onChangeText={setQ}
          placeholder="Search by name or username"
          placeholderTextColor={C.sub}
          autoCapitalize="none"
          style={styles.searchInput}
        />
      </View>
      {q.trim().length >= 2 && (
        <View style={{ gap: 2 }}>
          {found.length ? found.map(row) : <Text style={styles.sub}>{results.loading ? 'Searching…' : 'No one found.'}</Text>}
        </View>
      )}
      <Text style={styles.section}>Your friends</Text>
      {(friends.data ?? []).length ? (
        <View style={{ gap: 2 }}>{(friends.data ?? []).map(row)}</View>
      ) : (
        <Text style={styles.sub}>People you follow show up here. Find friends from the Friends page.</Text>
      )}
      <Button label={count ? `Invite ${count} ${count === 1 ? 'person' : 'people'}` : 'Choose people to invite'} disabled={busy || !count} onPress={invite} />
      {msg && <Text style={{ color: msg.startsWith('Not') ? C.loss : C.accent, fontFamily: F.semi }}>{msg}</Text>}
    </Card>
  );
}

const styles = themed(() => ({
  h2: { fontSize: 16, fontFamily: F.bold, color: C.text },
  section: { fontSize: 12, fontFamily: F.semi, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: S.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: S.sm, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 12, height: 44, backgroundColor: C.card },
  searchInput: { flex: 1, fontSize: 15, color: C.text, height: 44 },
  person: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 8 },
  name: { fontSize: 15, fontFamily: F.semi, color: C.text },
  sub: { fontSize: 12, color: C.sub },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.accent, borderColor: C.accent },
}));
