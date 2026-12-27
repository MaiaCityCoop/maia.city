// What a gate can say about a kept plug by itself: it is what it says, and it costs what it may. How
// it looks, and whether its maker and sources are true, a person says.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type Limits, outside } from './limits';
import { type Facts, fit, overOf, type Slot } from './slot';

export const LICENCES = ['CC0-1.0', 'CC-BY-4.0', 'ODbL-1.0'];
/** What stands around the thing has limits like the thing itself. */
const FACTS: Limits = {
	fits: [1, 1000],
	...{ by: 'line', at: 'line', says: 'line', broke: 'line' },
	licence: { words: LICENCES },
	rests: { list: 'line', least: 0, most: 20 }
};

/** The same content in one form only, whatever the order of its fields. */
const plain = (value: unknown): string =>
	JSON.stringify(value, (_, v) =>
		v && typeof v === 'object' && !Array.isArray(v)
			? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
			: v
	);
export const print = (text: string) => createHash('sha256').update(text).digest('hex');
/** Two different plugs never get one name, and the same plug always gets the same. */
export const nameOf = (word: string, facts: Facts) => `${word}-${print(plain(facts)).slice(0, 12)}`;

/** The slot a folder belongs to, with the last word of its name. */
export function slotOf(folder: string, slots: readonly Slot<any>[]): [Slot<any>, string] {
	const cut = folder.lastIndexOf('.');
	const [name, key] = [folder.slice(0, Math.max(cut, 0)), folder.slice(cut + 1)];
	const near = slots.filter((slot) => slot.name && slot.name === name);
	const slot = near.find((s) => Object.hasOwn(s.own, key)) ?? near.find((s) => s.more);
	if (slot && /^[\w-]+$/.test(key)) return [slot, key];
	const rows = near.flatMap((s) => Object.keys(s.own));
	const hint = near.length
		? `${name} has ${rows.join(', ')} and takes no new rows`
		: `there are ${[...new Set(slots.map((s) => s.name).filter(Boolean))].join(', ')}`;
	throw new Error(`no slot is called ${folder}: ${hint}`);
}

function factsWrong({ thing: _, ...facts }: Facts): string[] {
	const out = outside({ broke: '', ...facts }, FACTS);
	for (const word of ['by', 'says'] as const) if (facts[word] === '') out.push(`${word} is empty`);
	if (!/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(facts.at))
		out.push('at is no time like 2026-12-26T21:00Z');
	return out;
}

/**
 * Every reason why a kept plug may not stay. Empty: it keeps its promise. What it costs is measured
 * when it is new; later nothing about it can change, and measuring all of them would take for ever.
 */
export function refuse(
	path: string,
	folder: string,
	slots: readonly Slot<any>[],
	measure = true
): string[] {
	const [place, file] = path.split('/') as [string, string];
	const name = file.replace(/\.json$/, '');
	const wrong: string[] = [];
	try {
		const [slot, key] = slotOf(place, slots);
		const facts: Facts = JSON.parse(readFileSync(`${folder}/${path}`, 'utf8'));
		wrong.push(...factsWrong(facts));
		if (!slot.limits) wrong.push('its slot has no limits, so it takes no files');
		const right = nameOf(name.replace(/-[^-]*$/, ''), facts);
		if (name !== right) wrong.push(`its fingerprint makes it ${right}`);
		const fits = fit(slot, facts);
		const over = measure && slot.cost ? overOf(slot.cost(fits, key), slot.most) : [];
		return [...wrong, ...over.map((what) => `it asks for too much: ${what}`)];
	} catch (error) {
		return [...wrong, (error as Error).message];
	}
}
