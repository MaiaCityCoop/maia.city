// I-314: the profile page loads each part on its own. Better Auth guards some endpoints with a
// fresh session (younger than freshAge, a day): the session list (SESSION_NOT_FRESH) and deleting
// the account (SESSION_EXPIRED). Such a refusal is not a failure of the page: the part asks for a
// passkey confirmation (confirmWithPasskey in api.ts) and retries itself.

export type Result<T> = { data: T | null; error: { code?: string; message?: string } | null };
export type Key = {
	id: string;
	name?: string | null;
	createdAt: Date | string;
	deviceType?: string;
};
export type Account = {
	id: string;
	name: string;
	email: string;
	emailVerified: boolean;
	createdAt?: Date | string;
};
/** A session as Better Auth lists it, with our audience (api/auth.ts). */
export type Session = {
	id?: string;
	token?: string;
	userAgent?: string | null;
	audience?: string | null;
	createdAt?: Date | string;
	updatedAt?: Date | string;
};
export type Device = {
	id: string;
	token: string;
	name: string;
	/** The environment whose page signed in (I-304). */
	env: string;
	signedIn: string;
	active: string;
	current: boolean;
};
/** An agent you approved, as the account system lists it (api/agents.ts). */
export type Agent = {
	client: string;
	name: string;
	/** The environments it may act in. */
	reach: string[];
	approved: Date | string | null;
	used: Date | string | null;
	/** You confirmed its name (I-443); until then it is only what the app calls itself. */
	confirmed: boolean;
	/** Where it signs in from: tells two agents of one name apart. */
	answers_at: string[];
};
/** A part that loaded, or why not; stepUp: a passkey confirmation would let it load. */
export type Part<T> = { ok: true; data: T } | { ok: false; stepUp: boolean; error: string };

/** What a part says when it needs a fresh session: what to do, never Better Auth's code. */
export const STEP_UP_TEXT = {
	sessions: 'Confirm with your passkey to see your sessions.',
	delete: 'Confirm with your passkey, then delete your account.'
} as const;

const FRESHNESS = /^SESSION_(NOT_FRESH|EXPIRED)$|not fresh|session.*expired/i;

/** True when Better Auth refused only because the session is not fresh enough. */
export function needsStepUp(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const { code, message } = error as { code?: unknown; message?: unknown };
	return [code, message].some((s) => typeof s === 'string' && FRESHNESS.test(s));
}

/** One call, settled: its data, or a plain reason (the step-up text when freshness refused it). */
export async function settle<T, U = T>(
	call: () => Promise<Result<T>>,
	stepUpText: string,
	shape: (data: T | null) => U = (d) => d as U
): Promise<Part<U>> {
	try {
		const res = await call();
		if (!res.error) return { ok: true, data: shape(res.data) };
		if (needsStepUp(res.error)) return { ok: false, stepUp: true, error: stepUpText };
		return {
			ok: false,
			stepUp: false,
			error: res.error.message ?? 'That did not load. Try again.'
		};
	} catch (e) {
		return { ok: false, stepUp: false, error: e instanceof Error ? e.message : String(e) };
	}
}

export type ProfileCalls = {
	getSession: () => Promise<Result<{ user: Account; session?: { id: string } } | null>>;
	listUserPasskeys: () => Promise<Result<Key[]>>;
	listSessions: () => Promise<Result<Session[]>>;
};

// First match wins: Edge and the Claude app also say Chrome, and Chrome says Safari.
const BROWSERS: [RegExp, string][] = [
	[/\bClaude\//, 'Claude app'],
	[/\bEdg(e|A|iOS)?\//, 'Edge'],
	[/\b(OPR|Opera)\//, 'Opera'],
	[/\b(Firefox|FxiOS)\//, 'Firefox'],
	[/\b(HeadlessChrome|Chrome|CriOS)\//, 'Chrome'],
	[/\bSafari\//, 'Safari']
];
const SYSTEMS: [RegExp, string][] = [
	[/\biPhone\b/, 'iPhone'],
	[/\biPad\b/, 'iPad'],
	[/\bAndroid\b/, 'Android'],
	[/\bWindows\b/, 'Windows'],
	[/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
	[/\bCrOS\b/, 'ChromeOS'],
	[/\bLinux\b/, 'Linux']
];
const ENVIRONMENTS: Record<string, string> = {
	'maia-city:live': 'live',
	'maia-city:staging': 'next',
	'maia-city:local': 'local'
};

/** "Safari on iPhone": what a user agent says, in words. */
export function deviceName(userAgent?: string | null) {
	const first = (table: [RegExp, string][]) => table.find(([re]) => re.test(userAgent ?? ''))?.[1];
	return `${first(BROWSERS) ?? 'Unknown browser'} on ${first(SYSTEMS) ?? 'an unknown system'}`;
}

/** An ISO moment, or '' where the account system gave none. */
export function iso(d?: Date | string) {
	const t = d ? new Date(d) : null;
	return t && !Number.isNaN(t.getTime()) ? t.toISOString() : '';
}

/** One row per signed-in device: this one first, then the most recently active. */
export function deviceRows(all: Session[], current: string | null): Device[] {
	return all
		.flatMap(({ id, token, userAgent, audience, createdAt, updatedAt }) =>
			id && token
				? [
						{
							id,
							token,
							name: deviceName(userAgent),
							env: ENVIRONMENTS[audience ?? ''] ?? 'unbound',
							signedIn: iso(createdAt),
							active: iso(updatedAt),
							current: id === current
						}
					]
				: []
		)
		.sort((a, b) => Number(b.current) - Number(a.current) || b.active.localeCompare(a.active));
}

/** How many devices are signed in (or why that is hidden) and their sessions. */
export async function loadSessions(
	c: Pick<ProfileCalls, 'listSessions'>
): Promise<{ sessions: Part<number>; devices: Session[] }> {
	const all = await settle(c.listSessions, STEP_UP_TEXT.sessions, (list) => list ?? []);
	return all.ok
		? { sessions: { ok: true, data: all.data.length }, devices: all.data }
		: { sessions: all, devices: [] };
}

export const loadKeys = (c: Pick<ProfileCalls, 'listUserPasskeys'>) =>
	settle(c.listUserPasskeys, '', (list) => list ?? []);

/** What a page of another environment says: its session may not manage agents (I-304). */
export const AGENTS_ON_LIVE = 'Your agents are managed on your profile at maia.city.';

export async function loadAgents(
	listAgents: () => Promise<Result<Agent[]>>
): Promise<Part<Agent[]>> {
	const part = await settle(listAgents, '', (list) => list ?? []);
	return !part.ok && part.error.startsWith('session_foreign')
		? { ...part, error: AGENTS_ON_LIVE }
		: part;
}

/**
 * The page's parts, each on its own: who you are (no account means signed out), your passkeys and
 * the devices you are signed in on. A refused part never hides another.
 */
export async function loadProfile(c: ProfileCalls) {
	// settle never throws, so one part's refusal cannot reject the others.
	const [session, keys, signedIn] = await Promise.all([
		settle(c.getSession, '', (s) => s ?? null),
		loadKeys(c),
		loadSessions(c)
	]);
	return {
		account: session.ok ? (session.data?.user ?? null) : null,
		accountError: session.ok ? null : session.error,
		current: (session.ok && session.data?.session?.id) || null,
		keys,
		...signedIn
	};
}

/** The list with the session that asks. Confirming with a passkey signs in anew, so the session
 * the page opened with is then just another device. */
export async function reloadDevices(calls: Pick<ProfileCalls, 'getSession' | 'listSessions'>) {
	const [list, session] = await Promise.all([loadSessions(calls), settle(calls.getSession, '')]);
	return { ...list, current: (session.ok && session.data?.session?.id) || null };
}
