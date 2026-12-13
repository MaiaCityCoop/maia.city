// I-279: live's MCP briefs every session from the shared brain itself, so no client needs the maia
// mod: the wake packet goes into the instructions at initialize, and a cue onto the answer of an
// intent.claim (the start of every piece of work), keyed on the claimed intent's own words. No
// prompt leaves the machine. Both run as the signed-in account through its own ops, and both are
// silent when the brain cannot be read: a briefing never fails a session.
import type { Runtime } from './adapters';
import type { User } from './identity';
import { buildInstructions } from './instructions';
import { cueText, renderWake, type CueItem, type Wake } from './brain';
import { runCall, type OpCall } from './agent-tools';

async function first<T>(runtime: Runtime, user: User, call: OpCall): Promise<T | null> {
	// A brain that cannot be read leaves the session unbriefed: a briefing never fails a session.
	// Internal reads must not drain unread messages from the caller's session.
	return (await runCall(user, call, runtime).catch(() => null)) as T | null;
}

/**
 * What a session is told on connect, and what rules.get answers for a client that drops it
 * (I-214): live's rules, then the wake packet for the project.
 */
export async function connectText(adapters: Runtime, user: User, project: string): Promise<string> {
	const parts = [await buildInstructions(adapters, user), await wakeBlock(user, project, adapters)];
	return parts.filter(Boolean).join('\n\n');
}

/** The wake packet for a new MCP session; null when the brain holds or allows nothing. */
export async function wakeBlock(
	user: User,
	project: string,
	runtime: Runtime
): Promise<string | null> {
	const w = await first<Wake>(runtime, user, { op: 'brain.wake', input: { project } });
	try {
		return renderWake(w, project);
	} catch {
		return null; // a packet that cannot be rendered leaves the session unbriefed, never broken
	}
}

type Ran = { ok: boolean; result?: unknown };

/** The intent a result hands its session to work on: a claim's answer carries its brief. */
function claimedIntent(r: Ran): string | null {
	const brief = r.ok ? (r.result as { brief?: { id?: unknown } } | null)?.brief : undefined;
	return typeof brief?.id === 'string' ? brief.id : null;
}

/** A cue for each intent this execute call claimed (a brief in its answer); empty otherwise. */
export async function claimCues(
	user: User,
	project: string,
	results: Ran[],
	runtime: Runtime
): Promise<string[]> {
	const cues: string[] = [];
	for (const intent of results.map(claimedIntent)) {
		if (!intent) continue;
		const about = await first<{ title?: string; description?: string }>(runtime, user, {
			op: 'intent.get',
			input: { intent },
			fields: ['title', 'description']
		});
		const prompt = [about?.title, about?.description].filter(Boolean).join('. ').slice(0, 4096);
		if (!prompt) continue;
		const got = await first<{ items?: CueItem[] }>(runtime, user, {
			op: 'brain.cue',
			input: { project, prompt }
		});
		const text = cueText(got?.items ?? [], project);
		if (text) cues.push(text);
	}
	return cues;
}
