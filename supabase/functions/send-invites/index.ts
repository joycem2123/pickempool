// Commissioner sends invites: one individual email per person (never a group email).
// POST { leagueId, note?, mode?: 'new' | 'remind' }  with the commissioner's sign-in token.
import { CORS, admin, asUser, json } from '../_shared/supabase.ts';

const RESEND_BATCH = 'https://api.resend.com/emails/batch';
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function inviteEmail(opts: { firstName: string | null; commish: string; league: string; mode: string; note?: string; link: string; code: string }) {
  const hi = opts.firstName ? `Hi ${escape(opts.firstName)},` : 'Hi,';
  const pool = opts.mode === 'ats' ? "an NFL pick'em against the spread" : "an NFL pick'em";
  const note = opts.note ? `<p style="background:#F5F6F3;border-radius:8px;padding:10px 12px;color:#374151">"${escape(opts.note)}"</p>` : '';
  return `<div style="font-family:Inter,Arial,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:520px">
  <div style="background:#7A3B1C;color:#fff;padding:14px 16px;font-weight:700;font-size:18px;letter-spacing:.04em">LACES OUT</div>
  <div style="padding:16px">
    <p>${hi}</p>
    <p><strong>${escape(opts.commish)}</strong> invited you to join <strong>${escape(opts.league)}</strong>, ${pool}.</p>
    ${note}
    <p><a href="${opts.link}" style="display:inline-block;background:#166534;color:#fff;font-weight:700;padding:12px 18px;border-radius:10px;text-decoration:none">Create account &amp; join</a></p>
    <p style="font-size:12px;color:#4B5563">Or enter code ${opts.code} in the app. Laces Out is free for players.</p>
  </div></div>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const { leagueId, note, mode = 'new' } = await req.json();

  // Row-level security only shows invites to the league's commissioners: that is the permission check.
  const user = asUser(req);
  const { data: me } = await user.auth.getUser();
  const { data: isCommish } = await user.rpc('is_commish', { l: leagueId });
  if (!me.user || !isCommish) return json({ error: 'Only the commissioner can send invites' }, 403);

  const db = admin();
  const { data: league } = await db.from('leagues').select('name, mode, invite_code').eq('id', leagueId).single();
  const { data: profile } = await db.from('profiles').select('display_name').eq('id', me.user.id).single();
  let q = db.from('invites').select('id, email, first_name, token').eq('league_id', leagueId);
  q = mode === 'remind'
    ? q.in('status', ['sent', 'opened']).lt('sent_at', new Date(Date.now() - 3 * 86400000).toISOString())
    : q.eq('status', 'queued');
  const { data: invites } = await q.limit(100);
  if (!league || !invites?.length) return json({ sent: 0 });

  if (!Deno.env.get('RESEND_API_KEY')) {
    return json({ error: "Email sending isn't set up yet. Share the invite link or code instead." }, 503);
  }
  const appUrl = Deno.env.get('APP_URL')!; // e.g. https://pickpool.app/app
  const from = Deno.env.get('INVITE_FROM')!; // e.g. "Laces Out <invites@mail.pickpool.app>"
  const subject = `${profile?.display_name ?? 'Your commissioner'} invited you to ${league.name}`;
  const emails = invites.map((i) => ({
    from,
    to: [i.email],
    subject: mode === 'remind' ? `Reminder: ${subject}` : subject,
    html: inviteEmail({
      firstName: i.first_name,
      commish: profile?.display_name ?? 'Your commissioner',
      league: league.name,
      mode: league.mode,
      note,
      link: `${appUrl}/join/${i.token}`,
      code: league.invite_code,
    }),
    tags: [{ name: 'invite_id', value: i.id }],
  }));

  const res = await fetch(RESEND_BATCH, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify(emails),
  });
  const now = new Date().toISOString();
  if (!res.ok) {
    const err = await res.text();
    // 429 = daily sending limit: leave them queued so the commissioner can retry.
    if (res.status !== 429) {
      await db.from('invites').update({ status: 'failed', last_error: err.slice(0, 300) }).in('id', invites.map((i) => i.id));
    }
    return json({ error: 'Email service refused the batch', detail: err }, 502);
  }
  for (const i of invites) {
    const patch = mode === 'remind' ? { sent_at: now } : { status: 'sent', sent_at: now };
    await db.from('invites').update(patch).eq('id', i.id);
    if (mode === 'remind') await db.rpc('increment_invite_reminders', { invite: i.id });
  }
  return json({ sent: invites.length });
});
