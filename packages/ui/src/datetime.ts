/** All user-facing times are Asia/Kolkata with explicit day (ui-system.md P4). */
export const APP_TIME_ZONE = 'Asia/Kolkata';

const dayTimeFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: APP_TIME_ZONE,
});

/** "Tue 22:00" */
export function formatDayTime(date: Date): string {
  const parts = dayTimeFmt.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('hour')}:${get('minute')}`;
}

/** "in 3h", "in 45m", "in 2d"; "now" when < 1 minute. Past values return "". */
export function formatRelative(target: Date, now: Date): string {
  const ms = target.getTime() - now.getTime();
  if (ms < 0) return '';
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'now';
  if (min < 60) return `in ${min}m`;
  const h = Math.floor(min / 60);
  if (h < 48) return `in ${h}h`;
  return `in ${Math.floor(h / 24)}d`;
}
