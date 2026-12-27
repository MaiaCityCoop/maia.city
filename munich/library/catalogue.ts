// What the city is made of, one plain record for each thing. munich/bake/library/ finds them by
// looking through the code and the map, and writes them down with what only it can measure. Kept
// plugs are read again when the library opens, so a new one is there without another bake.
import type { Season } from '../film/types';
import { type Choices, type Spot, stands } from '../plugs/choice';
import type { Cost, Facts } from '../plugs/slot';
import { type Rgb, colourWord, plain, rgbOf, same, stem } from './words';

/** Broken ones are kept as well: `broke` says what is wrong. Waiting ones are made and not yet shown. */
export type State = 'runs' | 'kept' | 'broken' | 'waiting';
export const STATES: readonly State[] = ['runs', 'kept', 'broken', 'waiting'];

/** Metres east and south of Marienplatz, and how many stand around there. */
export type Place = { name: string; x: number; z: number; often: number };

export type Thing = {
	/** 'trees.species.lime', and with '@fine-f13c4a3cfa85' one version of it. Never changes. */
	id: string;
	/** One quiet word: 'trees', 'cars', 'landmarks'. */
	family: string;
	/** As people call it. */
	name: string;
	/** What it is good for, in a sentence. */
	says: string;
	tags: string[];
	/** The seasons one meets it in. */
	seasons: Season[];
	/** Where most of them stand, and how many there are in all; left out where nobody counted. */
	places: Place[];
	often?: number;
	by: string;
	licence: string;
	/** What it rests on, each with its own licence. */
	rests: string[];
	at: string;
	/** Measured, never claimed. Left out where nothing could be measured. */
	cost?: Cost;
	state: State;
	broke?: string;
	/** Why it waits. */
	waits?: string;
	/** What a choice needs: the slot's full name, and the plug's. The city's own has no plug. */
	slot?: string;
	plug?: string;
	/** The versions it was made from, if its maker wrote them down. */
	before?: string[];
	/** Its numbers, if it is made of numbers. */
	thing?: unknown;
	/** Where in the code it was found. */
	from: string[];
	/** Something to see it by: a camera in a film. */
	view?: { episode: string; shot: string; second: number };
};

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const MAKER = 'maia';
/** The repository has no licence yet, and the library says so instead of guessing one. */
export const NO_LICENCE = 'none yet';

/** Words the code uses for itself, where they say too little to a stranger. */
const NAMES: Record<string, string> = {
	'weather.clouds.field': 'Clouds',
	ubahn: 'Underground line',
	sbahn: 'Suburban line',
	'u-head': 'Underground train, front carriage',
	'u-middle': 'Underground train, middle carriage',
	's-head': 'Suburban train, front carriage',
	's-middle': 'Suburban train, middle carriage',
	mast: 'Street lamp on a mast',
	candelabra: 'Old street lamp with arms',
	cluster: 'Street lamp with globes',
	hung: 'Street lamp over the road',
	wire: 'Wire that holds a street lamp',
	bin: 'Litter bin',
	lid: 'Manhole cover',
	info: 'Information pillar',
	column: 'Advertising column',
	signU: 'Sign of the underground',
	signS: 'Sign of the suburban trains',
	signH: 'Sign of a stop',
	shelter: 'Shelter at a stop',
	signal: 'Traffic light',
	signalArm: 'Traffic light on an arm',
	hoop: 'Bicycle stand',
	beerset: 'Beer table with benches',
	counter: 'Market stall',
	tub: 'Planter',
	suv: 'SUV'
};

/** Whole parts of the city by the name of their slot. */
const WHOLE: Record<string, string> = {
	map: 'All of the ground',
	blocks: 'All houses, plain',
	trees: 'All trees',
	facades: 'All houses with their faces',
	weather: 'All of the weather',
	traffic: 'All of the traffic',
	people: 'All people',
	light: 'Sun and sky',
	picture: 'The last touch on the picture'
};

/** Last words of a slot that name no single thing. */
const HEAPS = /^(?:species|kinds?|furniture|fields?|looks?|surface|clothes|sounds?)?$/;

/**
 * 'Compact car', 'Short tram', but 'Lime' and 'Bicycle': the slot's last word where it helps. An
 * empty slot holds the whole parts, and null is for what has no slot.
 */
export function nameOf(slot: string | null, key: string): string {
	if (slot === '' && Object.hasOwn(WHOLE, key)) return WHOLE[key]!;
	for (const id of [`${slot}.${key}`, key]) if (Object.hasOwn(NAMES, id)) return NAMES[id]!;
	const last =
		slot
			?.split('.')
			.at(-1)
			?.replace(/^year$/, 'grass') ?? '';
	const [own, kind] = [stem(key.toLowerCase()), stem(last)];
	// A name of its own needs no word beside it: 'Innere Ludwigsbrücke'.
	if (/^\p{Lu}/u.test(key)) return key;
	if (HEAPS.test(last) || own === kind || same(kind).has(own)) return plain(key);
	return `${plain(key)} ${plain(last).toLowerCase()}`;
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
	!!value && typeof value === 'object' && !Array.isArray(value);

/** Linear light as the shaders count it, to the colour on a screen. */
const seen = (v: number) =>
	Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const isLinear = (value: unknown): value is number[] =>
	Array.isArray(value) &&
	value.length === 3 &&
	value.every((v) => typeof v === 'number' && v >= 0 && v <= 1);

/** The colours a thing is made of as words, the commonest first. */
export function coloursOf(thing: unknown): string[] {
	const found = new Map<string, number>();
	const note = (rgb: Rgb | null) => {
		if (!rgb) return;
		const word = colourWord(rgb);
		found.set(word, (found.get(word) ?? 0) + 1);
	};
	const walk = (value: unknown, name: string, deep: number): void => {
		if (typeof value === 'string') note(rgbOf(value));
		else if (typeof value === 'number') {
			if (/colou?r|hex|paint|tint/i.test(name) && value > 255) note(rgbOf(value));
		} else if (/colou?r|mortar/i.test(name) && isLinear(value))
			note(value.map(seen) as unknown as Rgb);
		else if (deep < 4 && value && typeof value === 'object')
			for (const [key, inner] of Object.entries(value))
				walk(inner, Array.isArray(value) ? name : key, deep + 1);
	};
	walk(thing, '', 0);
	return [...found].sort((a, b) => b[1] - a[1]).map(([word]) => word);
}

/** The single words a thing says about itself, such as `bark: 'furrowed'`. */
export function wordsIn(thing: unknown): string[] {
	if (!isFields(thing)) return [];
	return Object.entries(thing).flatMap(([key, value]) =>
		typeof value === 'string' &&
		/^[\p{L} -]{3,24}$/u.test(value) &&
		!/^(name|title|key)$/.test(key) &&
		!/^(yes|no|none|assumed|calculated|sourced)$/.test(value)
			? [value]
			: []
	);
}

/** The record of one kept plug. `own` is the thing whose slot it is made for, if that is known. */
export function plugThing(path: string, facts: Facts, own?: Thing): Thing {
	const [slot = '', plug = ''] = path.replace(/\.json$/, '').split('/');
	const word = plug.replace(/-[\da-f]{12}$/, '');
	const before = (facts as { before?: string | string[] }).before;
	const cut = slot.lastIndexOf('.');
	const name = own?.name ?? nameOf(slot.slice(0, Math.max(cut, 0)), slot.slice(cut + 1));
	return {
		id: `${slot}@${plug}`,
		family: own?.family ?? slot.split('.')[0]!,
		name: `${name}, ${plain(word).toLowerCase()}`,
		says: facts.says,
		tags: [...new Set([...(own?.tags ?? []), ...coloursOf(facts.thing), word])],
		seasons: own?.seasons ?? [...SEASONS],
		// It stands nowhere until somebody chooses it.
		places: [],
		by: facts.by,
		licence: facts.licence,
		rests: facts.rests,
		at: facts.at,
		state: facts.broke ? 'broken' : 'kept',
		...(facts.broke && { broke: facts.broke }),
		slot,
		plug,
		...(before && { before: [before].flat() }),
		...(cut > 0 && { thing: facts.thing }),
		from: [cut > 0 ? `plugs/kept/${slot}/${plug}.json` : `versions/${slot}/${plug}`]
	};
}

/**
 * The shelf as it is now: what the bake found, every plug that came since, and what the choices of
 * this world say about who runs. A thing whose slot holds another one now is kept, not running.
 */
export function current(
	baked: readonly Thing[],
	kept: Readonly<Record<string, Facts>> = {},
	choices: readonly Choices[] = [],
	spot: Spot = {}
): Thing[] {
	const all = new Map(baked.map((thing) => [thing.id, thing]));
	for (const [path, facts] of Object.entries(kept)) {
		const [slot = ''] = path.split('/');
		const fresh = plugThing(path, facts, all.get(slot));
		const old = all.get(fresh.id);
		all.set(fresh.id, old?.cost ? { ...fresh, cost: old.cost } : fresh);
	}
	return [...all.values()].map((thing) => {
		if (!thing.slot || !choices.length) return thing;
		const chosen = stands(choices, thing.slot, spot);
		if (!thing.plug) return chosen && thing.state === 'runs' ? { ...thing, state: 'kept' } : thing;
		return chosen === thing.plug ? { ...thing, state: 'runs' } : thing;
	});
}

/** One thing a line, sorted, so that two bakes on two branches seldom touch the same line. */
export const written = (things: readonly Thing[]): string =>
	`${[...things]
		.sort((a, b) => (a.id < b.id ? -1 : 1))
		.map((thing) => JSON.stringify(thing))
		.join('\n')}\n`;
export const read = (text: string): Thing[] =>
	text
		.split('\n')
		.filter(Boolean)
		.map((line) => JSON.parse(line) as Thing);
