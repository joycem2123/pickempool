const ET = 'America/New_York';

/** "Sun 1:00 PM" */
export const kickoffLabel = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: ET });

/** "1:00 PM" */
export const timeLabel = (iso: string) => new Date(iso).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ET });

/** "SUNDAY", for grouping games by day */
export const dayLabel = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'long', timeZone: ET }).toUpperCase();

/** "2d 4h", "1h 35m", "12m", "now" */
export function countdown(ms: number): string {
  if (ms <= 0) return 'now';
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export const record = (r: { w: number; l: number }) => `${r.w}-${r.l}`;

/** "Good morning" etc. by the user's local time */
export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** "Sep 10" in Eastern time */
export const dateLabel = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: ET });
