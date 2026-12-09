import { lineLockTime } from '@pickpool/engine';

/**
 * The app's clock. With live data it is the real time. In demo mode it is set to
 * 2:30 PM ET on the Sunday of the current NFL week, so there are finished, live and
 * upcoming games to look at whatever day the demo is opened. It still ticks in real time.
 */
let offset = 0;

export const now = () => new Date(Date.now() + offset);

/** Demo: move the clock to Sunday 2:30 PM ET of this week. Returns that week's Tuesday lock. */
export function startDemoClock(): Date {
  const real = new Date();
  const lock = lineLockTime(real); // the most recent Tuesday 12:00 PM ET
  const sunday = lock.getTime() + 5 * 86400000 + 2.5 * 3600000;
  offset = sunday - real.getTime();
  return lock;
}
