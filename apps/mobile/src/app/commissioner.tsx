import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, Share, Switch, Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { parseEmails } from '@/lib/emails';
import { columnLabels, guessColumns, pickSheet, sheetToInviteText, type ImportColumns, type ImportedSheet } from '@/lib/importFile';
import type { Invite, League, LeagueSettings } from '@/lib/model';
import { useLeagues } from '@/lib/useLeague';
import { DuesField, formatDues } from '@/ui/DuesField';
import { Body, Button, Card, Chip, Eyebrow, H1, Icon, Pills, Screen, Segmented, Tap } from '@/ui/kit';
import { InviteFriends } from '@/ui/InviteFriends';
import { RulesForm, Stepper, Toggle } from '@/ui/RulesForm';
import { Select } from '@/ui/Select';
import { C, F, R, S, themed } from '@/ui/theme';

type Tab = 'invites' | 'dues' | 'rules';
type RuleTab = 'schedule' | 'entries' | 'scoring' | 'picksheet' | 'tiebreakers' | 'dues' | 'privacy';

const INVITE_BASE = 'https://pickpool.expo.app';

export default function Commissioner() {
  const { current, reload } = useLeagues();
  const [tab, setTab] = useState<Tab>('invites');
  if (!current) return <Screen><Body>Loading…</Body></Screen>;
  if (current.myRole !== 'commissioner' && current.myRole !== 'co_commissioner') return <Screen><Body>Only the commissioner can open this page.</Body></Screen>;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.md }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Eyebrow color={C.push}>COMMISSIONER CENTRE</Eyebrow>
          <H1>{current.name}</H1>
        </View>
        {current.myRole === 'commissioner' && <LeagueMenu league={current} onDeleted={reload} />}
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
      {tab === 'invites' && (
        <>
          <Requests leagueId={current.id} />
          <InviteFriends leagueId={current.id} />
          <Invites leagueId={current.id} name={current.name} code={current.inviteCode} />
        </>
      )}
      {tab === 'dues' && <Dues leagueId={current.id} amountCents={current.duesAmountCents} />}
      {tab === 'rules' && <Rules key={current.id} league={current} onSaved={reload} />}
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

function Invites({ leagueId, name, code }: { leagueId: string; name: string; code: string }) {
  const invites = useLoad(() => api.invites(leagueId), [leagueId], 'invites');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<{ file: ImportedSheet; cols: ImportColumns } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const applySheet = (file: ImportedSheet, cols: ImportColumns) => {
    setSheet({ file, cols });
    setText(sheetToInviteText(file.rows, cols));
  };
  async function upload() {
    setFileError(null);
    try {
      const file = await pickSheet();
      if (!file) return;
      if (!file.rows.length) throw new Error('That file looks empty.');
      const cols = guessColumns(file.rows);
      if (cols.email == null) throw new Error('No email addresses found in that file.');
      applySheet(file, cols);
    } catch (e) {
      setFileError((e as Error).message);
    }
  }
  const parsed = parseEmails(text, (invites.data ?? []).filter((i) => i.status === 'joined').map((i) => i.email));
  const ready = parsed.filter((p) => p.status === 'ready');
  const link = `${INVITE_BASE}/join-league?code=${code}`;
  const shareLink = () => Share.share({ message: `Join ${name} on Laces Out: ${link} (code ${code})` });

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
        <Text style={styles.h2}>Invite by email</Text>
        <Body style={{ fontSize: 13 }}>Upload a spreadsheet, or paste a list: commas, spaces or one per line. “Mike Hall &lt;mike@example.com&gt;” keeps the first name for the greeting.</Body>
        <Button label="Upload CSV or Excel file" kind="secondary" icon="upload" onPress={upload} />
        {fileError && <Text style={{ color: C.loss, fontFamily: F.semi }}>{fileError}</Text>}
        {sheet && (
          <View style={{ gap: S.sm }}>
            <Text style={{ fontFamily: F.semi, color: C.text }}>
              {sheet.file.fileName} · {sheet.file.rows.length - (sheet.cols.header ? 1 : 0)} rows
            </Text>
            {(() => {
              const labels = columnLabels(sheet.file.rows, sheet.cols.header);
              const opts = labels.map((l, i) => ({ value: String(i), label: l }));
              const none = [{ value: '-', label: 'None' }, ...opts];
              const pick = (k: keyof Pick<ImportColumns, 'email' | 'name' | 'last'>) => (v: string) =>
                applySheet(sheet.file, { ...sheet.cols, [k]: v === '-' ? null : Number(v) });
              return (
                <>
                  <Select label="Email column" value={String(sheet.cols.email)} options={opts} onChange={pick('email')} />
                  <Select label="First name column" value={sheet.cols.name == null ? '-' : String(sheet.cols.name)} options={none} onChange={pick('name')} />
                  <Select label="Last name column" value={sheet.cols.last == null ? '-' : String(sheet.cols.last)} options={none} onChange={pick('last')} />
                </>
              );
            })()}
          </View>
        )}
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
        <Body style={{ fontSize: 12 }}>Each invite is a separate email to one person, never a group email.</Body>
        {msg && <Text style={{ color: msg.startsWith('Not') ? C.loss : C.accent, fontFamily: F.semi }}>{msg}</Text>}
      </Card>

      <Card>
        <Text style={styles.h2}>Share an invite link</Text>
        <Body style={{ fontSize: 13 }}>Send it in a group chat or text. Anyone with it can sign up and join with code {code}.</Body>
        <Text selectable style={styles.link}>
          {link}
        </Text>
        <Button label="Share invite link" kind="secondary" icon="share" onPress={shareLink} />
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
  const dues = useLoad(() => api.dues(leagueId), [leagueId], 'dues');
  const rows = dues.data ?? [];
  const paid = rows.filter((r) => r.paid).length;
  return (
    <>
      <Card>
        <Eyebrow>ENTRY DUES · COLLECTED BY YOU, OFFLINE</Eyebrow>
        <Text style={styles.h2}>
          {paid} of {rows.length} paid{amountCents != null ? ` · ${formatDues(amountCents)} each` : ''}
        </Text>
        <Text style={styles.help}>
          {amountCents != null
            ? `${formatDues(paid * amountCents)} of ${formatDues(rows.length * amountCents)} collected. Change the amount in Rules → Dues.`
            : 'No dues amount set. Add one in Rules → Dues, or just tick who has paid.'}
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
        Laces Out doesn’t hold or move money between players. Ticking a box is only your record; members see their own status. Every change is logged.
      </Body>
    </>
  );
}

function Rules({ league, onSaved }: { league: League; onSaved: () => void }) {
  const initial: LeagueSettings = {
    rules: league.rules,
    startWeek: league.startWeek,
    endWeek: league.endWeek,
    entriesLocked: league.entriesLocked,
    entriesCloseWeek: league.entriesCloseWeek,
    duesAmountCents: league.duesAmountCents,
  };
  const [draft, setDraft] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<RuleTab>('schedule');
  const set = (p: Partial<LeagueSettings>) => {
    setDraft((d) => ({ ...d, ...p }));
    setState('idle');
  };
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);

  async function save() {
    setState('saving');
    setError(null);
    try {
      await api.updateLeague(league.id, draft);
      setState('saved');
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
    }
  }

  const saveBtn = (
    <Button label={state === 'saving' ? 'Saving…' : state === 'saved' && !changed ? 'Saved' : 'Save rules'} icon="check" disabled={state === 'saving' || !changed} onPress={save} />
  );

  const sections: { value: RuleTab; label: string }[] = [
    { value: 'schedule', label: 'Schedule' },
    { value: 'entries', label: 'Entries' },
    { value: 'scoring', label: 'Scoring' },
    { value: 'picksheet', label: 'Picksheet' },
    { value: 'tiebreakers', label: 'Tiebreakers' },
    { value: 'dues', label: 'Dues' },
    { value: 'privacy', label: 'Privacy' },
  ];

  return (
    <>
      <Pills value={section} onChange={setSection} options={sections} />

      {section === 'schedule' && (
        <Section title="Schedule" help="Which weeks count toward standings.">
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Start week</Text>
            <Stepper label="start week" value={draft.startWeek} min={1} max={draft.endWeek} format={(v) => `Week ${v}`} onChange={(startWeek) => set({ startWeek })} />
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>End week</Text>
            <Stepper label="end week" value={draft.endWeek} min={draft.startWeek} max={18} format={(v) => `Week ${v}`} onChange={(endWeek) => set({ endWeek })} />
          </View>
          <Body style={{ fontSize: 12 }}>Only weeks {draft.startWeek}–{draft.endWeek} count toward standings.</Body>
        </Section>
      )}

      {section === 'entries' && (
        <Section title="Entries" help="Who can still join.">
          <Toggle label="Lock entries now" help="No one new can join, by code, invite or request." value={draft.entriesLocked} onChange={(entriesLocked) => set({ entriesLocked })} />
          {!draft.entriesLocked && (
            <Toggle
              label="Entry deadline"
              help="Close the league to new players after a week of your choosing."
              value={draft.entriesCloseWeek != null}
              onChange={(on) => set({ entriesCloseWeek: on ? Math.max(draft.startWeek, 1) : null })}>
              {draft.entriesCloseWeek != null && (
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Close after</Text>
                  <Stepper label="entry deadline week" value={draft.entriesCloseWeek} min={1} max={18} format={(v) => `Week ${v}`} onChange={(entriesCloseWeek) => set({ entriesCloseWeek })} />
                </View>
              )}
            </Toggle>
          )}
        </Section>
      )}

      {(section === 'scoring' || section === 'picksheet' || section === 'tiebreakers') && (
        <Section
          title={sections.find((x) => x.value === section)!.label}
          help={
            section === 'scoring'
              ? 'How picks are scored, weighted weeks and dropped weeks.'
              : section === 'picksheet'
                ? 'When picks lock and what happens if someone forgets.'
                : 'How ties are broken, each week and for the season.'
          }>
          <RulesForm section={section} weeks={[draft.startWeek, draft.endWeek]} rules={draft.rules} onChange={(rules) => set({ rules })} />
        </Section>
      )}

      {section === 'privacy' && (
        <Section title="Privacy" help="Who sees what, and when.">
          <View style={[styles.rowBetween, { alignItems: 'flex-start' }]}>
            <Icon name="eye" size={16} color={C.sub} />
            <Text style={[styles.help, { flex: 1 }]}>
              Your picks are yours until they go public. Thursday and Saturday picks show to the league at kickoff. Every Sunday and Monday pick shows at 1:00 PM ET Sunday (or at kickoff for an earlier game, like London), and locks then too, so no one can copy. The database enforces this, not just the app.
            </Text>
          </View>
          <Body style={{ fontSize: 12 }}>Lines: DraftKings Sportsbook, locked Tuesday 12:00 PM ET. Rule changes apply from the next game that locks.</Body>
        </Section>
      )}

      {section === 'dues' && (
        <Section title="Dues" help="What each player owes you for the season.">
          <DuesField value={draft.duesAmountCents} onChange={(duesAmountCents) => set({ duesAmountCents })} />
        </Section>
      )}

      {error && <Text style={{ color: C.loss, fontFamily: F.semi }}>{error}</Text>}
      {section !== 'privacy' && saveBtn}
    </>
  );
}

/** ••• menu at the top right: league actions that don't belong in the rules (delete). */
function LeagueMenu({ league, onDeleted }: { league: League; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setOpen(false);
    setConfirm(false);
    setError(null);
  };
  return (
    <>
      <Tap accessibilityLabel="League actions" onPress={() => setOpen(true)} style={styles.moreBtn}>
        <Icon name="more" size={20} color={C.text} />
      </Tap>
      <Modal transparent animationType="fade" visible={open} onRequestClose={close}>
        <Pressable style={styles.scrim} onPress={close}>
          <Pressable style={styles.menu} onPress={() => undefined}>
            {!confirm ? (
              <>
                <Tap accessibilityLabel="Delete league" onPress={() => setConfirm(true)} style={styles.menuItem}>
                  <Icon name="trash" size={16} color={C.loss} />
                  <Text style={[styles.label, { color: C.loss }]}>Delete league</Text>
                </Tap>
                <Tap accessibilityLabel="Cancel" onPress={close} style={styles.menuItem}>
                  <Text style={styles.label}>Cancel</Text>
                </Tap>
              </>
            ) : (
              <View style={{ gap: S.sm }}>
                <Text style={[styles.label, { color: C.loss }]}>
                  Delete {league.name} for everyone? Picks, standings and invites are removed. This can&apos;t be undone.
                </Text>
                <Button
                  label="Yes, delete the league"
                  kind="danger"
                  onPress={async () => {
                    try {
                      await api.deleteLeague(league.id);
                      close();
                      onDeleted();
                      router.replace('/');
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                />
                <Button label="Keep the league" kind="ghost" onPress={close} />
                {error && <Text style={{ color: C.loss }}>{error}</Text>}
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Section({ title, help, children }: { title: string; help: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: S.md }}>
      <View style={{ gap: 2 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.help}>{help}</Text>
      </View>
      {children}
    </View>
  );
}

function Requests({ leagueId }: { leagueId: string }) {
  const reqs = useLoad(() => api.joinRequests(leagueId), [leagueId], 'joinRequests');
  if (!reqs.data?.length) return null;
  return (
    <Card>
      <Text style={styles.h2}>Asked to join</Text>
      {reqs.data.map((r) => (
        <View key={r.userId} style={[styles.rowBetween, { paddingVertical: 4 }]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontFamily: F.semi, color: C.text }}>{r.name}</Text>
            {r.username && <Text style={{ color: C.sub, fontSize: 12 }}>@{r.username}</Text>}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Button small label="Decline" kind="secondary" onPress={() => api.decideJoinRequest(leagueId, r.userId, false).then(reqs.reload)} />
            <Button small label="Approve" onPress={() => api.decideJoinRequest(leagueId, r.userId, true).then(reqs.reload)} />
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = themed(() => ({
  h2: { fontSize: 16, fontFamily: F.bold, color: C.text },
  moreBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: S.lg },
  menu: { backgroundColor: C.card, borderRadius: R.lg, padding: S.md, gap: S.xs, maxWidth: 420, width: '100%', alignSelf: 'center' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 12, paddingHorizontal: S.sm },
  label: { fontSize: 14, fontFamily: F.semi, color: C.text },
  sectionTitle: { fontSize: 20, fontFamily: F.bold, color: C.text },
  help: { fontSize: 12, color: C.sub, lineHeight: 17 },
  link: { fontFamily: F.medium, fontSize: 13, color: C.accent, backgroundColor: C.bgRaised, borderRadius: R.sm, padding: S.sm },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 12, fontSize: 15, color: C.text, backgroundColor: C.card },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  listRow: { backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.md, paddingHorizontal: S.md, minHeight: 56 },
  bar: { height: 10, backgroundColor: C.bgRaised, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.accent },
}));

