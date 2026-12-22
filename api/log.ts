// One way to log in the API. Each event is one JSON line with its level, a
// stable event name and its fields, so logs can be searched by field instead of read as prose. An
// error is written as its name, message and stack. A field whose name looks like a credential or a
// personal value (token, secret, password, key, authorization, cookie, session, email) is written
// as [redacted] (rule 18), at any depth. No timestamp: the platform stamps each line.

export type Level = 'info' | 'warn' | 'error';

const SENSITIVE =
	/token|secret|password|passwd|api_?key|private_?key|authorization|cookie|session|email/i;

/** A value as it may be logged: errors spelled out, sensitive fields hidden, cycles cut. */
function loggable(value: unknown, seen = new WeakSet<object>()): unknown {
	if (value instanceof Error)
		return { name: value.name, message: value.message, stack: value.stack };
	if (!value || typeof value !== 'object') return value;
	if (seen.has(value)) return '[cycle]';
	seen.add(value);
	if (Array.isArray(value)) return value.map((v) => loggable(v, seen));
	return Object.fromEntries(
		Object.entries(value).map(([k, v]) => [k, SENSITIVE.test(k) ? '[redacted]' : loggable(v, seen)])
	);
}

/** One event, one line: log('error', 'request.failed', { path, error }). */
export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
	const line = JSON.stringify({ level, event, ...(loggable(fields) as object) });
	if (level === 'error') console.error(line);
	else if (level === 'warn') console.warn(line);
	else console.log(line);
}
