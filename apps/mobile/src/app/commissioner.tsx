import type { LeagueRules } from '@pickpool/engine';
import { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { parseEmails } from '@/lib/emails';
import type { Invite } from '@/lib/model';
import { useLeagues } from '@/lib/useLeague';
import { Body, Button, Card, Chip, Eyebrow, H1, Screen, Segmented } from '@/ui/kit';
import { RulesForm } from '@/ui/RulesForm';
import { C, F, R, S } from '@/ui/theme';

type Tab = 'invites' | 'dues' | 'rules';

export default function Commissioner() {
  const { current, reload } = useLeagues();
  const [tab, setTab] = useState<Tab>('invites');
  if (!current) return <Screen><Body>Loading…</Body></Screen>;
  if (current.myRole === 'member') return <Screen><Body>Only the commissioner can open this page.</Body></Screen>;
  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Eyebrow color={C.push}>COMMISSIONER CENTRE</Eyebrow>
        <H1>{current.name}</H1>
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'invites', label: 'Invites' },
          { value: 'dues', label: 'Dues' },
          { value: 'rules', label: 'Rules' },
        ]}
      />
      {tab === 'invites' && <Invites leagueId={current.id} code={current.inviteCode} />}
      {tab === 'dues' && <Dues leagueId={current.id} amountCents={current.duesAmountCents} />}
      {tab === 'rules' && <Rules leagueId={current.id} rules={current.rules} onSaved={reload} />}
    </Screen>
  );
}

const STATUS: Record<Invite['status'], [string, 'green' | 'orange' | 'blue' | 'red' | 'gray']> = {
  queued: ['READY', 'gray'],
  sent: ['SENT', 'gray'],
  opened: ['OPENED', 'orange'],
  signed_up: ['SIGNED UP', 'blue'],
  joined: ['JOINED', 'green'],
  bounced: ['BOUNCED', 'red'],
  failed: ['FAILED', 'red'],
};

function Invites({ leagueId, code }: { leagueId: string; code: string }) {
  const invites = useLoad(() => api.invites(leagueId), [leagueId]);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const parsed = parseEmails(text, (invites.data ?? []).filter((i) => i.status === 'joined').map((i) => i.email));
  const ready = parsed.filter((p) => p.status === 'ready');

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      await api.addInvites(leagueId, ready.map((r) => ({ email: r.email, firstName: r.firstName })));
      const n = await api.sendInvites(leagueId, note.trim() || undefined);
      setMsg(`${n} personal invite${n === 1 ? '' : 's'} sent. Each person got their own email with a link to sign up and join.`);
      setText('');
      invites.reload();
    } catch (e) {
      setMsg(`Not sent: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <Text style={styles.h2}>Mass import emails</Text>
        <Body style={{ fontSize: 13 }}>Paste a list: commas, spaces or one per line. “Mike Hall &lt;mike@example.com&gt;” keeps the first name for the greeting.</Body>
        <TextInput
          accessibilityLabel="Emails to invite"
          multiline
          value={text}
          onChangeText={setText}
          placeholder={'mike@example.com, tara@example.com\nRachel W <rachel@example.com>'}
          placeholderTextColor={C.sub}
          style={[styles.input, { minHeight: 120, textAlignVertical: 'top', paddingTop: 10 }]}
        />
        {parsed.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: F.semi, color: C.text }}>
              {parsed.length} found · {ready.length} ready
            </Text>
            {parsed.slice(0, 12).map((p, i) => (
              <View key={`${p.email}${i}`} style={styles.rowBetween}>
                <Text style={{ color: C.text, flexShrink: 1 }} numberOfLines={1}>
                  {p.email}
                  {p.firstName ? ` · ${p.firstName}` : ''}
                </Text>
                <Chip
                  label={{ ready: 'READY', invalid: 'INVALID', duplicate: 'DUPLICATE', member: 'ALREADY IN' }[p.status]}
                  tone={{ ready: 'green', invalid: 'red', duplicate: 'gray', member: 'blue' }[p.status] as 'green'}
                />
              </View>
            ))}
            {parsed.length > 12 && <Body style={{ fontSize: 12 }}>+ {parsed.length - 12} more</Body>}
          </View>
        )}
        <TextInput
          accessibilityLabel="Personal note"
          value={note}
          onChangeText={setNote}
          placeholder="Personal note (optional)"
          placeholderTextColor={C.sub}
          style={styles.input}
        />
        <Button label={`Send ${ready.length} personal invite${ready.length === 1 ? '' : 's'}`} onPress={send} disabled={busy || !ready.length} />
        <Body style={{ fontSize: 12 }}>Each invite is a separate email to one person, never a group email. Or share code {code}.</Body>
        {msg && <Text style={{ color: msg.startsWith('Not') ? C.loss : C.accent, fontFamily: F.semi }}>{msg}</Text>}
      </Card>

      <Text style={styles.h2}>Invites</Text>
      {(invites.data ?? []).map((i) => (
        <View key={i.id} style={[styles.listRow, styles.rowBetween]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontFamily: F.semi, color: C.text }} numberOfLines={1}>
              {i.email}
            </Text>
            <Text style={{ color: C.sub, fontSize: 12 }}>{i.sentAt ? `Sent ${new Date(i.sentAt).toLocaleDateString()}` : 'Not sent yet'}</Text>
          </View>
          <Chip label={STATUS[i.status][0]} tone={STATUS[i.status][1]} />
        </View>
      ))}
    </>
  );
}

function Dues({ leagueId, amountCents }: { leagueId: string; amountCents: number | null }) {
  const dues = useLoad(() => api.dues(leagueId), [leagueId]);
  const rows = dues.data ?? [];
  const paid = rows.filter((r) => r.paid).length;
  return (
    <>
      <Card>
        <Eyebrow>ENTRY DUES · COLLECTED BY YOU, OFFLINE</Eyebrow>
        <Text style={styles.h2}>
          {paid} of {rows.length} paid{amountCents != null ? ` · $${(amountCents / 100).toFixed(0)} each` : ''}
        </Text>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${(100 * paid) / Math.max(1, rows.length)}%` }]} />
        </View>
      </Card>
      {rows.map((r) => (
        <View key={r.userId} style={[styles.listRow, styles.rowBetween]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontFamily: F.semi, color: C.text }}>{r.name}</Text>
            <Text style={{ color: C.sub, fontSize: 12 }}>{r.paid ? r.note ?? 'Paid' : 'Not paid yet'}</Text>
          </View>
          <Switch
            accessibilityLabel={`${r.name} has paid`}
            value={r.paid}
            onValueChange={(v) => api.setDues(leagueId, r.userId, v).then(dues.reload)}
            trackColor={{ true: C.accent, false: C.line }}
            thumbColor={C.text}
          />
        </View>
      ))}
      <Body style={{ fontSize: 12 }}>
        PickPool doesn’t hold or move money between players. Ticking a box is only your record; members see their own status. Every change is logged.
      </Body>
    </>
  );
}

function Rules({ leagueId, rules, onSaved }: { leagueId: string; rules: LeagueRules; onSaved: () => void }) {
  const [draft, setDraft] = useState(rules);
  const [saved, setSaved] = useState(false);
  return (
    <>
      <RulesForm
        rules={draft}
        onChange={(r) => {
          setDraft(r);
          setSaved(false);
        }}
      />
      <Body style={{ fontSize: 13 }}>Lines: Caesars Sportsbook, locked Tuesday 12:00 PM ET. Rule changes apply from next week.</Body>
      <Button label={saved ? 'Saved' : 'Save rules'} onPress={() => api.updateRules(leagueId, draft).then(() => (setSaved(true), onSaved()))} />
    </>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 16, fontFamily: F.bold, color: C.text },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 12, fontSize: 15, color: C.text, backgroundColor: C.card },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  listRow: { backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.md, paddingHorizontal: S.md, minHeight: 56 },
  bar: { height: 10, backgroundColor: C.bgRaised, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.accent },
});

