// Seals a plug: fills in what a draft leaves out, gives it its name for good and checks it.
//
//   bun munich/plugs/keep.ts trees.species.lime                    says what the slot takes
//   bun munich/plugs/keep.ts trees.species.lime fine lime.json     keeps a draft
//   bun munich/plugs/keep.ts weather.clouds.field rows rows.json rows.glsl
//
// A draft says by, says, licence and rests, and only those numbers of its thing that differ from the
// city's own. A shader comes as a file of its own and is kept as lines. A kept plug is never edited
// again; a better one is a new file with a new name.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { nameOf, refuse, slotOf } from './check';
import { KEPT, slots as allSlots } from './find';
import type { Facts, Slot } from './slot';

export type Draft = Pick<Facts, 'by' | 'says' | 'licence' | 'rests'> & Partial<Facts>;

/** The repository's own formatting, so that a sealed file passes the same lint as all others. */
function tidy(text: string): string {
	const cmd = ['bunx', 'biome', 'format', '--stdin-file-path=plug.json'];
	const cwd = new URL('../../', import.meta.url).pathname;
	const done = Bun.spawnSync(cmd, { cwd, stdin: Buffer.from(text) });
	if (!done.success) throw new Error(`it cannot be formatted: ${done.stderr}`);
	return done.stdout.toString();
}

/** What a slot asks for: its promise, its limits, and the city's own thing to start from. */
export function tell(place: string, slots: readonly Slot<any>[]): string {
	const [slot, key] = slotOf(place, slots);
	const { says, limits, own } = slot;
	const lines = (thing: unknown) =>
		Array.isArray(thing) && typeof thing[0] === 'string'
			? thing.join('\n')
			: JSON.stringify(thing, null, '\t');
	const now = Object.hasOwn(own, key) ? lines(own[key]) : `Nothing yet; it would be a new row.`;
	return `${place}\n\n${says}\n\nLimits: ${lines(limits)}\n\nThe city's own:\n${now}`;
}

/** Writes the plug and returns its path, or throws with every reason why it may not be kept. */
export async function keep(
	place: string,
	word: string,
	draft: Draft,
	shader?: string,
	how: { folder?: string; slots?: readonly Slot<any>[] } = {}
): Promise<string> {
	const { folder = KEPT, slots = await allSlots() } = how;
	const [slot, key] = slotOf(place, slots);
	if (!/^[a-z][a-z0-9]*$/.test(word)) throw new Error('the word is one of small letters');
	const now = `${new Date().toISOString().slice(0, 16)}Z`;
	const facts: Facts = {
		fits: slot.version,
		at: now,
		...draft,
		thing: shader ? shader.trimEnd().split('\n') : { ...slot.own[key], ...(draft.thing as object) }
	};
	const path = `${place}/${nameOf(word, facts)}`;
	const file = `${folder}/${path}.json`;
	if (existsSync(file)) return path;
	mkdirSync(`${folder}/${place}`, { recursive: true });
	writeFileSync(file, tidy(JSON.stringify(facts)));
	const wrong = refuse(`${path}.json`, folder, slots);
	if (!wrong.length) return path;
	rmSync(file);
	throw new Error(wrong.join('\n'));
}

if (import.meta.main) {
	const [place, word, draft, shader] = process.argv.slice(2);
	if (!place) throw new Error('say which: <slot> [<word> <draft.json> [<shader.glsl>]]');
	if (!word || !draft) console.log(tell(place, await allSlots()));
	else {
		const text = shader && readFileSync(shader, 'utf8');
		console.log(await keep(place, word, JSON.parse(readFileSync(draft, 'utf8')), text));
	}
}
