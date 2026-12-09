export type ParsedEmail =
  | { email: string; firstName?: string; status: 'ready' }
  | { email: string; firstName?: string; status: 'invalid' | 'duplicate' | 'member' };

const EMAIL = /^[^\s@<>(),;]+@[^\s@<>(),;]+\.[a-z]{2,}$/i;

/**
 * Parse pasted text or a CSV column into invite rows. Accepts commas, semicolons, spaces or new
 * lines between entries, and "Mike Hall <mike@example.com>" style names. Flags invalid
 * addresses, repeats, and people already in the league.
 */
export function parseEmails(text: string, existing: string[] = []): ParsedEmail[] {
  const known = new Set(existing.map((e) => e.toLowerCase()));
  const seen = new Set<string>();
  const out: ParsedEmail[] = [];
  const named = /([^<>,;\n]*?)\s*<([^>]+)>/g;
  let rest = text.replace(named, (_m, name: string, email: string) => {
    out.push(classify(email, name.trim().split(/\s+/)[0] || undefined));
    return ' ';
  });
  rest = rest.replace(/^email.*$/im, ''); // CSV header row
  for (const raw of rest.split(/[\s,;]+/)) {
    const email = raw.trim().replace(/^"|"$/g, '');
    if (email && email.includes('@')) out.push(classify(email));
  }
  return out;

  function classify(emailRaw: string, firstName?: string): ParsedEmail {
    const email = emailRaw.trim().toLowerCase();
    if (!EMAIL.test(email)) return { email, firstName, status: 'invalid' };
    if (known.has(email)) return { email, firstName, status: 'member' };
    if (seen.has(email)) return { email, firstName, status: 'duplicate' };
    seen.add(email);
    return { email, firstName, status: 'ready' };
  }
}
