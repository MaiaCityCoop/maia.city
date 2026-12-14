// I-291: the Proposal review at a glance. One compact card per intent the release carries: what
// needs attention (a loosened or retired gate, a changed Security gate) stands out and comes first; everything else is
// quiet and one tap away. The rules for the card live here; SignRelease.svelte only draws them.
import type { CheckChange } from './check-card';
import { duration, plural, stopwatch } from './format';

export type GateChange = {
	name: string;
	title: string;
	change: 'new' | 'changed' | 'retired';
	rule?: string | null;
	prev_rule?: string | null;
	loosens?: boolean;
	/** A Security gate with a new source or rule: the signer reads it. */
	security_changed?: boolean;
};

export type ReleaseIntent = {
	id: string;
	name: string;
	title: string;
	base: string;
	head: string;
	pr_number?: number;
	pr_chain?: number[];
	principles?: string | null;
	gates: GateChange[];
	/** null: the snapshot's paths could not be read; the card leaves areas out. */
	areas?: string[] | null;
	quiet?: boolean;
	numbers?: { fix_rounds: number; reverts: number; idea_to_proposal_s: number };
};

/** The button's words: how many intents it signs and how many of them loosen a gate. */
export function signLabel(intents: ReleaseIntent[]): string {
	const loose = intents.filter(loosensAny).length;
	const base = `Sign ${intents.length} for live`;
	return loose ? `${base}, ${loose} loosen${loose === 1 ? 's' : ''} a gate` : base;
}

export const loosensAny = (i: ReleaseIntent) => i.gates.some((g) => g.loosens);

/** A gate change the signer must read before signing. */
export const loud = (g: GateChange) => !!(g.loosens || g.security_changed);

/** Intents with a loud gate change first, otherwise the release's own order. */
export function cardOrder(intents: ReleaseIntent[]): ReleaseIntent[] {
	return [...intents].sort((a, b) => Number(b.gates.some(loud)) - Number(a.gates.some(loud)));
}

const GROUP = { new: 1, changed: 2, retired: 2 } as const;

/** Gate changes for the details: loud ones first, then new, then changed (and kept retirements). */
export function gateOrder(gates: GateChange[]): GateChange[] {
	const rank = (g: GateChange) => (loud(g) ? 0 : GROUP[g.change]);
	return [...gates].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** One line per gate change: "G-52 retired, was == 1", "G-44 changed, == 1 to <= 2". */
export function gateLine(g: GateChange): string {
	if (g.change === 'retired') return `${g.name} retired, was ${g.prev_rule ?? '?'}`;
	if (g.change === 'new') return `${g.name} new${g.rule ? `, ${g.rule}` : ''}`;
	const rule =
		g.prev_rule && g.prev_rule !== g.rule ? `${g.prev_rule} to ${g.rule}` : (g.rule ?? '');
	const read = g.security_changed ? ', Security: read its source' : '';
	return `${g.name} changed${rule ? `, ${rule}` : ''}${read}`;
}

/** The chip row: loosens and a changed Security gate (red), the count of gate changes, then the risk areas; unknown areas left out. */
export function chips(i: ReleaseIntent): { text: string; loud?: boolean }[] {
	const out: { text: string; loud?: boolean }[] = [];
	if (loosensAny(i)) out.push({ text: 'loosens', loud: true });
	if (i.gates.some((g) => g.security_changed))
		out.push({ text: 'security gate changed', loud: true });
	if (i.gates.length) out.push({ text: plural(i.gates.length, 'gate') });
	if (i.quiet) out.push({ text: 'tests only' });
	for (const a of i.areas ?? []) out.push({ text: a });
	return out;
}

/** At least an hour: a proposal is never "0 h" or minutes from its idea. */
const hours = (s: number) => duration(Math.max(3600, s));

/** The muted numbers line: fix rounds, reverts, time from idea. */
export function numbersLine(i: ReleaseIntent): string {
	const n = i.numbers;
	if (!n) return '';
	return [
		plural(n.fix_rounds, 'fix round'),
		plural(n.reverts, 'revert'),
		`${hours(n.idea_to_proposal_s)} from idea`
	].join(' · ');
}

export type Principle = { label: string; text: string };

/** The four labels a First principles section answers (G-51), with the words that name each. */
const LABELS: [string, RegExp][] = [
	['Cuts', /\bcuts?\b/i],
	['Unifies', /\bunif(y|ies)\b/i],
	['Rebuilds', /\brebuil(d|ds|t)\b|verified ground/i],
	['Leaves out', /\bleaves? out\b|on purpose/i]
];

/** Bullet or heading marks and a leading "What it cuts:" style label, removed. */
function body(line: string): string {
	const t = line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/\*\*/g, '');
	const colon = t.indexOf(':');
	return colon >= 0 && colon < 40 && LABELS.some(([, re]) => re.test(t.slice(0, colon)))
		? t.slice(colon + 1).trim()
		: t.trim();
}

/**
 * The First principles as short labelled lines (Cuts, Unifies, Rebuilds, Leaves out). Each line of
 * the section goes to the first label its opening words name; a line naming none continues the one
 * before. Text before any label keeps no label.
 */
export function principleLines(text: string | null | undefined): Principle[] {
	if (!text) return [];
	const out: Principle[] = [];
	for (const raw of text.split('\n')) {
		if (!raw.trim()) continue;
		const head = raw.replace(/\*\*/g, '').slice(0, 40);
		const label = LABELS.find(([, re]) => re.test(head))?.[0];
		const last = out[out.length - 1];
		if (label && !out.some((p) => p.label === label)) out.push({ label, text: body(raw) });
		else if (last) last.text = `${last.text} ${body(raw)}`;
		else out.push({ label: '', text: body(raw) });
	}
	return out;
}

export type Release = {
	id: string;
	name: string;
	intents: ReleaseIntent[];
	snapshot: string;
	supersedes?: string;
	approvals?: string[];
	digest: string;
	/** Every check this release changes, part of what is signed. Absent when none does. */
	checks?: CheckChange[];
	/** The last delivery was too slow, and this release may pass because it works on that. */
	slow?: { seconds: number | null; limit: number; riders: string[] } | null;
	candidate: string;
	artifact: string;
	stage: { run_id: string; evidence: string };
};

export const fullDigest = (s?: string) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

/**
 * After signing, renewal is offered when Live has one. A check that failed offers it too: opening it
 * shows the reason, which would otherwise stay hidden.
 */
export const offersRenewal = (
	at: { deploying: boolean; release: boolean; renewing: boolean },
	check: { value?: boolean; error: string | null }
) => at.renewing || (at.deploying && !at.release && (!!check.value || !!check.error));

/** Why the passkey gave no signature. */
export const passkeyFailure = (error: unknown) =>
	error instanceof Error && error.name === 'NotAllowedError'
		? 'Passkey confirmation was canceled or timed out. No signature was sent.'
		: 'Passkey confirmation was unavailable. No signature was sent.';

// Approval digests are ordered by revision, not by the visible card order.
export function completeRenewal(r: Release) {
	return (
		fullDigest(r.supersedes) &&
		fullDigest(r.digest) &&
		fullDigest(r.artifact) &&
		fullDigest(r.stage?.evidence) &&
		/^[1-9]\d*$/.test(r.stage.run_id) &&
		/^[a-f0-9]{40}$/.test(r.candidate) &&
		r.intents.length > 0 &&
		Array.isArray(r.approvals) &&
		r.approvals.length === r.intents.length &&
		r.approvals.every(fullDigest)
	);
}

/** How the last delivery missed its limit. */
export const slowLine = (seconds: number | null, limit: number) =>
	`The last delivery ${seconds ? `took ${stopwatch(seconds)}` : 'has no measured time'}. The limit is ${stopwatch(limit)} without your signature.`;

/** Why this release passes the limit all the same, and what it brings along. */
export function exceptionLine({ slow, intents }: Pick<Release, 'slow' | 'intents'>) {
	if (!slow) return '';
	const names = intents.filter((i) => slow.riders.includes(i.id)).map((i) => i.name);
	const along = names.length ? ` It also brings along ${names.join(', ')}.` : '';
	return `${slowLine(slow.seconds, slow.limit)} This release may pass because it changes the delivery itself.${along}`;
}

export function reviewFailure(code: string) {
	const [reason, seconds, limit] = code.split(':');
	switch (reason) {
		case 'delivery_too_slow': {
			return `${slowLine(Number(seconds) || null, Number(limit))} Nothing new can be signed until the delivery itself is faster.`;
		}
		case 'review_unavailable':
			return 'PR reviews could not be verified. Check again when GitHub is available.';
		case 'unreviewed_head':
			return 'A required PR approval is missing or withdrawn. Obtain fresh approval for the same head, then check again.';
		case 'no_challenge':
		case 'stale_review':
		case 'no_pending_release':
			return 'The review changed or expired. Refresh the board and review the current release before signing.';
		case 'stage_unattested':
		case 'incomplete_release_review':
			return 'Release evidence is incomplete. Verify staging and the current approvals before signing.';
		case 'no_passkeys':
			return 'Sign in with the account that registered your passkey.';
		default:
			return 'Live could not confirm this review. Check the current release and your sign-in before trying again.';
	}
}
