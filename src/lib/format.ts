// The one formatter of the frontend. Dates, times, durations, hashes, plurals and
// sizes are written here and nowhere else (a gate counts the copies). Times read in UTC, so a line
// says the same on every screen.

/** "30s", "3h", "2d": how long ago, compact. */
export function ago(iso: string, now = Date.now()) {
	const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
	if (s < 60) return `${Math.floor(s)}s`;
	if (s < 3600) return `${Math.floor(s / 60)}m`;
	if (s < 86400) return `${Math.floor(s / 3600)}h`;
	return `${Math.floor(s / 86400)}d`;
}

/** "2026-12-10 09:05": a moment to the minute, from an ISO string. */
export const stamp = (iso: string) => iso.slice(0, 16).replace('T', ' ');

/** "2026-12-10": the day of an ISO string. */
export const day = (iso: string) => iso.slice(0, 10);

/** "09:05": the time of day of an ISO string. */
export const clock = (iso: string) => iso.slice(11, 16);

/** "Friday, October 30, 9:20 AM UTC": a moment written out in full. */
export const longStamp = (iso: string) =>
	new Date(iso).toLocaleString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'UTC',
		timeZoneName: 'short'
	});

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 min", "5 h", "3 d": a length of time in seconds, rounded to its largest unit. */
export function duration(seconds: number) {
	if (seconds < HOUR) return `${Math.round(seconds / MINUTE)} min`;
	if (seconds < DAY) return `${Math.round(seconds / HOUR)} h`;
	return `${Math.round(seconds / DAY)} d`;
}

/** "29,550". */
export const count = (n: number) => n.toLocaleString('en-US');
/** "12 min 20 s": an exact short time. */
export const stopwatch = (seconds: number) =>
	`${Math.floor(seconds / MINUTE)} min ${seconds % MINUTE} s`;

/** "1:04.5": a moment of something that plays. */
export const playtime = (seconds: number) =>
	`${Math.floor(seconds / MINUTE)}:${(seconds % MINUTE).toFixed(1).padStart(4, '0')}`;

/** The first n characters of a hash or a commit. */
export const short = (hash: string, n = 7) => hash.slice(0, n);

/** "1 memory", "2 memories": a count with its word. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "512 B", "2.0 KB", "3.4 MB": a size in bytes; nothing for none. */
export function bytes(n: number | null | undefined) {
	if (n == null) return '';
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
	return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** The days between an ISO moment's UTC day and now's: 0 today, 1 yesterday. */
const daysAgo = (iso: string, now: number) =>
	Math.round(
		(Date.parse(new Date(now).toISOString().slice(0, 10)) - Date.parse(iso.slice(0, 10))) / 864e5
	);

/** A mail list's time: "12:15" today, "Yesterday", "8 Dec", "8 Dec 2025" in another year. */
export function mailTime(iso: string, now = Date.now()) {
	const ago = daysAgo(iso, now);
	if (ago === 0) return clock(iso);
	if (ago === 1) return 'Yesterday';
	const d = new Date(iso);
	const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
	return d.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		...(!sameYear && { year: 'numeric' }),
		timeZone: 'UTC'
	});
}

/** A mail list's day group: "Today", "Yesterday", "Tuesday, 8 December". */
export function mailDay(iso: string, now = Date.now()) {
	const ago = daysAgo(iso, now);
	if (ago === 0) return 'Today';
	if (ago === 1) return 'Yesterday';
	const d = new Date(iso);
	const part = (o: Intl.DateTimeFormatOptions) =>
		d.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
	const year =
		d.getUTCFullYear() === new Date(now).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`;
	return `${part({ weekday: 'long' })}, ${part({ day: 'numeric', month: 'long' })}${year}`;
}

/** Times the viewer needs in their own time zone (leases, posts and trace details). */
export const localStamp = (iso: string, options?: Intl.DateTimeFormatOptions) =>
	new Date(iso).toLocaleString(undefined, options);

/** An hour of any day as a clock says it, to five minutes: 18.5 is "18:30". */
export function atHour(hour: number) {
	const two = (n: number) => String(n).padStart(2, '0');
	const minutes = Math.round(hour * 12) * 5;
	return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}
