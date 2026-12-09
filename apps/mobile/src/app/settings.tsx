import { teamInfo } from '@pickpool/engine';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { Me } from '@/lib/model';
import { useApp } from '@/store/app';
import { Avatar, Button, Display, Icon, Label, Row, Screen, SectionTitle, Spacer, Tap, TeamBadge, tick, type IconName } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';

type Appearance = 'light' | 'dark' | 'system';

const MODES: { value: Appearance; label: string; icon: IconName; bg: string; card: string; ink: string }[] = [
  { value: 'light', label: 'Light', icon: 'sun', bg: '#F3F4F7', card: '#FFFFFF', ink: '#0E1116' },
  { value: 'dark', label: 'Dark', icon: 'moon', bg: '#07090D', card: '#171E2A', ink: '#F4F6FA' },
  { value: 'system', label: 'Match phone', icon: 'phone', bg: '#F3F4F7', card: '#171E2A', ink: '#7A8494' },
];

export default function Settings() {
  const me = useLoad(() => api.me(), [], 'me');
  const appearance = useApp((s) => s.appearance);
  const setAppearance = useApp((s) => s.setAppearance);
  const team = useApp((s) => s.favoriteTeam);

  return (
    <Screen>
      <Row gap={S.md}>
        <Avatar name={me.data?.name ?? '?'} size={52} ring={C.accent} />
        <View style={{ flex: 1 }}>
          <Display size={30}>{me.data?.name ?? 'Your account'}</Display>
          <Text style={styles.meta}>{me.data?.username ? `@${me.data.username}` : api.demo ? 'Demo account' : 'Signed in'}</Text>
        </View>
      </Row>

      <SectionTitle title="Profile" />
      {me.data && <Profile key={me.data.id} me={me.data} onSaved={me.reload} />}

      <SectionTitle title="Appearance" />
      <View style={styles.modes}>
        {MODES.map((m) => {
          const on = appearance === m.value;
          return (
            <Tap
              key={m.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${m.label} appearance`}
              onPress={() => {
                if (!on) tick();
                setAppearance(m.value);
              }}
              style={[styles.mode, on && { borderColor: C.accent, backgroundColor: C.accentSoft }]}>
              {/* A tiny picture of the app in this mode */}
              <View style={[styles.preview, { backgroundColor: m.bg }]}>
                {m.value === 'system' && <View style={[styles.half, { backgroundColor: '#07090D' }]} />}
                <View style={[styles.previewCard, { backgroundColor: m.card }]}>
                  <View style={[styles.previewBar, { backgroundColor: C.accent }]} />
                  <View style={[styles.previewLine, { backgroundColor: alpha(m.ink, 0.35) }]} />
                </View>
              </View>
              <Row gap={6}>
                <View style={[styles.radio, on && { borderColor: C.accent }]}>{on && <View style={[styles.dot, { backgroundColor: C.accent }]} />}</View>
                <Text style={styles.modeLabel}>{m.label}</Text>
              </Row>
            </Tap>
          );
        })}
      </View>
      <Text style={styles.meta}>Dark mode is easier on the eyes at night games. Match phone follows your phone’s setting.</Text>

      <SectionTitle title="Your team" />
      <Tap haptic onPress={() => router.push('/team')} style={styles.rowCard}>
        {team ? (
          <TeamBadge team={team} size={40} />
        ) : (
          <View style={styles.emptyBadge}>
            <Icon name="star" color={C.dim} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{team ? `${teamInfo(team).market} ${teamInfo(team).nickname}` : 'Choose your team'}</Text>
          <Text style={styles.meta}>{team ? 'The app wears their colours' : 'Theme the app in their colours'}</Text>
        </View>
        <Icon name="chevronRight" color={C.dim} />
      </Tap>

      <SectionTitle title="About" />
      <View style={styles.rowCard}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>Lines</Label>
          <Text style={styles.body}>DraftKings Sportsbook via The Odds API, locked every Tuesday at 12:00 PM ET. FanDuel, then BetMGM, if DraftKings has no line.</Text>
        </View>
      </View>
      <View style={styles.rowCard}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>Money</Label>
          <Text style={styles.body}>Free to play. Laces Out never holds or moves money between players.</Text>
        </View>
      </View>

      {!api.demo && (
        <>
          <Spacer />
          <Button label="Sign out" kind="danger" onPress={() => api.signOut().then(() => router.replace('/sign-in'))} />
        </>
      )}
    </Screen>
  );
}

function Profile({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const [first, setFirst] = useState(me.firstName ?? '');
  const [last, setLast] = useState(me.lastName ?? '');
  const [username, setUsername] = useState(me.username ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = first !== (me.firstName ?? '') || last !== (me.lastName ?? '') || username !== (me.username ?? '');
  const valid = first.trim() && last.trim() && /^[a-zA-Z0-9_.]{3,20}$/.test(username);
  return (
    <View style={[styles.rowCard, { flexDirection: 'column', alignItems: 'stretch' }]}>
      <Row gap={S.sm}>
        <TextInput accessibilityLabel="First name" value={first} onChangeText={setFirst} placeholder="First name" placeholderTextColor={C.dim} style={[styles.input, { flex: 1 }]} />
        <TextInput accessibilityLabel="Last name" value={last} onChangeText={setLast} placeholder="Last name" placeholderTextColor={C.dim} style={[styles.input, { flex: 1 }]} />
      </Row>
      <TextInput
        accessibilityLabel="Username"
        value={username}
        onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 20))}
        placeholder="username"
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={C.dim}
        style={styles.input}
      />
      {msg && <Text style={{ color: msg.ok ? C.win : C.loss, fontFamily: F.medium }}>{msg.text}</Text>}
      <Button
        small
        label="Save profile"
        disabled={!changed || !valid}
        onPress={async () => {
          setMsg(null);
          try {
            if (username.toLowerCase() !== (me.username ?? '').toLowerCase() && !(await api.usernameAvailable(username))) {
              setMsg({ ok: false, text: `@${username} is taken` });
              return;
            }
            await api.updateProfile({ firstName: first.trim(), lastName: last.trim(), username });
            setMsg({ ok: true, text: 'Saved' });
            onSaved();
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message });
          }
        }}
      />
    </View>
  );
}

const styles = themed(() => ({
  input: { height: 44, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 12, fontSize: 15, color: C.text },
  meta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
  title: { fontFamily: F.bold, fontSize: 15, color: C.text },
  body: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.sub },
  modes: { flexDirection: 'row', gap: S.sm },
  mode: { flex: 1, gap: S.sm, padding: S.sm, borderRadius: R.lg, borderWidth: 1.5, borderColor: C.lineSoft, backgroundColor: C.card },
  preview: { height: 72, borderRadius: R.md, padding: 8, justifyContent: 'flex-end', overflow: 'hidden', borderWidth: 1, borderColor: C.lineSoft },
  half: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%' },
  previewCard: { borderRadius: 6, padding: 6, gap: 4 },
  previewBar: { height: 6, width: '60%', borderRadius: 3 },
  previewLine: { height: 4, width: '85%', borderRadius: 2 },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  modeLabel: { fontFamily: F.semi, fontSize: 13, color: C.text, flexShrink: 1 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.lg,
    padding: S.md,
  },
  emptyBadge: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
}));
