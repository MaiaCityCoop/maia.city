// Turns what the eyes have seen into one plain record for each thing. Two tables that tell of the
// same car, one its size and one its weight, become one car; the slot it has goes first.
import type { Episode, Season, Shot } from '../../film/types';
import {
	coloursOf,
	MAKER,
	nameOf,
	NO_LICENCE,
	SEASONS,
	type Thing,
	wordsIn
} from '../../library/catalogue';
import { covers, plain, same, slug, split, stem, stems } from '../../library/words';
import { isEpisode, isPoint, isRow, look, type Module, type Row, type Seen } from './eyes';

/** Where a folder's things belong. The longest beginning wins; an unknown folder is its own family. */
const FAMILIES: Record<string, string> = {
	'engine/facades': 'houses',
	'engine/guest': 'vehicles',
	'engine/guest/body': 'movements',
	'engine/lake': 'lake',
	'engine/lake/life': 'animals',
	'engine/meadow': 'grass',
	'engine/move': 'vehicles',
	'engine/parts.ts': 'whole parts',
	'engine/people/catalog.ts': 'street furniture',
	'engine/people/motion': 'movements',
	'engine/plants': 'trees',
	'engine/play/boats': 'boats',
	'engine/render': 'picture',
	'engine/riverside': 'bridges',
	'engine/riverside/houses': 'landmarks',
	'engine/traffic': 'vehicles',
	'engine/under': 'stations',
	'engine/under/trains': 'trains',
	'plugs/slots/clouds.ts': 'sky',
	'plugs/slots/parts.ts': 'whole parts',
	'plugs/slots/species.ts': 'trees',
	'plugs/slots/wall.ts': 'houses',
	film: 'films'
};
export function folderFamily(path: string): string {
	const parts = path.split('/');
	for (let n = parts.length; n > 0; n--) {
		const hit = FAMILIES[parts.slice(0, n).join('/')];
		if (hit) return hit;
	}
	return parts[0] === 'plugs' ? '' : (parts[1] ?? parts[0]!).replace(/\.ts$/, '');
}

const isKind = (family: string, word: string): boolean => {
	const f = stem(family);
	return f === word || same(f).has(word) || covers(f).has(word);
};

/** A slot says its family. A loose vehicle joins the one it is a kind of: 'compact' is of 'cars'. */
function familyOf(seen: Seen, named: readonly string[]): string {
	const { slot, key, title, module, row } = seen;
	if (slot?.about?.family) return slot.about.family;
	if ('shader' in row) return 'shaders';
	const folder = folderFamily(module.path) || slot?.name.split('.')[0] || 'whole parts';
	if (folder !== 'vehicles') return folder;
	const find = (word: string) => named.find((f) => isKind(f, stem(word.toLowerCase())));
	const own = find(key);
	if (own) return own;
	const wide = title.split('_').map(find).find(Boolean);
	seen.of = !!wide;
	return wide ?? folder;
}

/** 'engine/meadow/blade.glsl.ts' and 'FLOOR' make 'blade floor'. */
function shaderName({ title, module }: Seen): string {
	const names = module.path.replace(/(\.glsl)?\.ts$/, '').split('/');
	// A file called 'glsl' or 'index' says nothing; the folder around it does.
	const base = names
		.findLast((name) => !/^(?:index|glsl|shader)$/.test(name))!
		.replace(/-?glsl$/, '');
	const words = title
		.toLowerCase()
		.split('_')
		.filter((w) => w !== 'glsl' && w !== base);
	return [plain(base), ...words].join(' ');
}
function idOf(seen: Seen, family: string): string {
	const { key, slot, row, module } = seen;
	if (slot) return slot.name ? `${slot.name}.${key}` : key;
	if ('shader' in row)
		return `shaders.${slug(module.path.split('/')[1]!)}.${slug(shaderName(seen))}`;
	const word = typeof row.name === 'string' && 'title' in row ? row.name : key;
	return `${slug(family)}.${slug(plain(word))}`;
}

/** 'neues rathaus' is written as a name in German: every word but the small ones. */
const proper = (text: string) =>
	text.replace(/\p{L}+/gu, (word) =>
		/^(?:and|of|the|in|der|die|das|am|zum)$/.test(word)
			? word
			: word[0]!.toUpperCase() + word.slice(1)
	);
/** What it is called, and whether people gave that name. */
function nameFor(seen: Seen, family: string): [name: string, given: boolean] {
	const { key, slot, row, title } = seen;
	if ('shader' in row) return [`${shaderName(seen)} shader`, false];
	const word = [row.title, row.name].find((v) => typeof v === 'string') as string | undefined;
	const system = { u: ', underground', s: ', suburban trains' }[String(row.system)] ?? '';
	if (word && !slot && /^\p{Lu}| /u.test(word))
		return [word[0]!.toUpperCase() + word.slice(1) + system, true];
	if (family === 'landmarks') return [proper(plain(word ?? key)), false];
	if (!slot && !word && seen.of)
		return [`${plain(title.toLowerCase())}: ${plain(key).toLowerCase()}`, false];
	return [nameOf(slot?.name ?? null, word ?? key), false];
}

const sentence = (text: string): string => {
	const first = text.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? text;
	return first.length > 220 ? `${first.slice(0, 217).replace(/\s\S*$/, '')} …` : first;
};

/** Whoever collects others comes last, so a thing is told by the file that makes it. */
const collects = (m: Module) => /(?:index|list|parts)\.ts$/.test(m.path);

/** What is written about a thing nearest to it, and how near: 3 above its own name, 0 nothing. */
function told(
	seen: Seen,
	by: ReadonlyMap<string, Module>,
	makers: readonly Module[]
): [near: number, text: string] {
	const { key, slot, row, module, title } = seen;
	if (typeof row.hook === 'string') return [3, row.hook];
	if (typeof row.depth === 'number' && typeof row.system === 'string')
		return [3, `Its platforms lie ${row.depth} m under the street.`];
	const own = module.notes[key];
	if (own) return [3, own];
	// A table names what another file makes; there stands what it is.
	for (const path of slot ? [] : module.uses) {
		const note = by.get(path)?.notes[key];
		if (note) return [2, note];
	}
	const about = slot?.about as { from?: string } | undefined;
	if (about?.from) return [1.5, `Grown from ${about.from}.`.replace(/\s*\([^)]*\/[^)]*\)/g, '')];
	if (slot && !slot.name) {
		// Whole parts say what goes in and out; what one is says the file that builds it.
		const maker = makers.find((m) => m.runs || m.rests);
		return [1.5, maker?.head ?? 'As the city builds it today. Older versions are kept beside it.'];
	}
	if (slot) return [0.5, slot.says];
	const text = module.notes[title] ?? module.head;
	// The file that builds it knows most, then a table that speaks of its family, a collector least.
	if (!seen.table) return [collects(module) ? 0.9 : 1.2, text];
	return [stems(text).includes(stem(split(folderFamily(module.path))[0]!)) ? 1.1 : 1, text];
}

/** Whether all a thing brings is a promise to be built later: an empty `build() {}`. */
const isStub = (row: Row) =>
	['build', 'make'].some((n) => typeof row[n] === 'function' && /\{\s*\}$/.test(String(row[n])));
const UNUSED = 'It is made, but the city that opens in the browser does not show it yet.';

const folderOf = (m: Module) => m.path.split('/').slice(0, 2).join('/');
/** The files that build what stands in a slot: what it imports, or for a whole part its layer's. */
function makersOf({ slot, key, module }: Seen, by: ReadonlyMap<string, Module>): Module[] {
	if (!slot) return [];
	const all = [...by.values()];
	if (!slot.name) {
		// What runs tells most of a part, and there the file that holds it together.
		const near = (m: Module) => m.path.split('/').length + (m.runs || m.rests ? 0 : 9);
		const fill = all.filter((m) => m.layers.includes(key)).sort((a, b) => near(a) - near(b));
		return fill.length
			? fill
			: all.filter((m) => m.path.startsWith('engine/') && m.path.endsWith(`/${key}.ts`));
	}
	const used = module.uses.map((path) => by.get(path)).filter((m) => m !== undefined);
	const parts = used.filter((m) => /^engine\/[^/]+\//.test(m.path));
	if (!parts.length) return used.filter((m) => m.path.startsWith('engine/'));
	// The folder it takes most from is the one that makes it.
	const share = (m: Module) => parts.filter((p) => folderOf(p) === folderOf(m)).length;
	return parts.toSorted((a, b) => share(b) - share(a));
}

function waiting(seen: Seen, makers: readonly Module[]): string | undefined {
	const { slot, row, module } = seen;
	if (isStub(row)) return 'Only its place and its outline are there; nothing is built yet.';
	if (!slot) return module.runs ? undefined : UNUSED;
	if (slot.about?.waits) return `Not to be seen alone yet: ${slot.about.waits}`;
	if (!makers.length) return;
	// The city's own rows of a slot run as soon as the city uses the folder they come from first. Of
	// the parts that fill one layer some may still wait.
	const first = makers.filter((m) => folderOf(m) === folderOf(makers[0]!));
	const runs = slot.name ? first.every((m) => m.runs) : makers.some((m) => m.runs);
	return runs ? undefined : UNUSED;
}

const placeOf = (row: Row): [number, number] | null => {
	const door = isRow(row.place) ? row.place.door : null;
	for (const at of [row.at, door, [row.x, row.z]]) if (isPoint(at)) return at;
	return null;
};
type Draft = { thing: Thing; near: number; given: boolean };

function record(seen: Seen, family: string, by: ReadonlyMap<string, Module>): Draft {
	const { key, row, slot, module } = seen;
	const makers = makersOf(seen, by);
	const waits = waiting(seen, makers);
	const at = placeOf(row);
	const system = { u: 'underground', s: 'suburban' }[String(row.system)];
	const colours = 'shader' in row ? [] : coloursOf(row);
	const words = [...colours, ...wordsIn(row), system ?? '', plain(key).toLowerCase()];
	const [near, text] = told(seen, by, makers);
	const [name, given] = nameFor(seen, family);
	const thing: Thing = {
		id: idOf(seen, family),
		family,
		name,
		says: sentence(text),
		tags: [...new Set(words.filter(Boolean))],
		seasons: [...SEASONS],
		places: at ? [{ name: '', x: at[0], z: at[1], often: 1 }] : [],
		...(at && { often: 1 }),
		by: MAKER,
		licence: NO_LICENCE,
		rests: [],
		at: '',
		state: waits ? 'waiting' : 'runs',
		...(waits && { waits }),
		...(slot && { slot: slot.name ? `${slot.name}.${key}` : key }),
		...(slot?.limits && { thing: slot.own[key] }),
		from: [...new Set([module, ...makers].map(({ path }) => path))]
	};
	return { thing, near, given };
}

const HOURS: readonly [until: number, word: string][] = [
	[5, 'night'],
	[9, 'morning'],
	[17, 'day'],
	[21, 'evening'],
	[24, 'night']
];
/** A camera of a film: where it stands, and the hour and weather it stands in. */
function camera(episode: Episode, shot: Shot, module: Module): Thing {
	const { eye } = shot.keys[0]!;
	const { hour, season, weather } = shot.world;
	const time = HOURS.find(([until]) => hour < until)?.[1] ?? 'night';
	return {
		id: `cameras.${episode.id}.${shot.id}`,
		family: 'cameras',
		name: `${plain(shot.id)}, ${shot.place}`,
		says: shot.cues[0]?.text ?? `${shot.lasts} seconds of the film "${episode.title}".`,
		tags: ['film', time, season, weather, ...shot.layers],
		seasons: [season as Season],
		places: [{ name: shot.place, x: eye[0], z: eye[2], often: 1 }],
		...{ by: MAKER, licence: NO_LICENCE, rests: [], at: '' },
		state: module.runs ? 'runs' : 'waiting',
		from: [module.path],
		view: { episode: episode.id, shot: shot.id, second: Math.round(shot.lasts / 2) }
	};
}

/** One record of two that are the same thing. The nearest words win, and whoever has a slot names it. */
function join(a: Draft, b: Draft): Draft {
	const [first, more] = b.thing.slot && !a.thing.slot ? [b, a] : [a, b];
	const { waits, ...rest } = { ...more.thing, ...first.thing };
	// What has a slot knows best whether it runs; two loose tables run when one of them does.
	const runs = first.thing.slot
		? first.thing.state === 'runs'
		: [a, b].some(({ thing }) => thing.state === 'runs');
	const thing: Thing = {
		...rest,
		name: (more.given && !first.given ? more : first).thing.name,
		says: (more.near > first.near ? more : first).thing.says,
		tags: [...new Set([...first.thing.tags, ...more.thing.tags])],
		places: first.thing.places.length ? first.thing.places : more.thing.places,
		state: runs ? 'runs' : 'waiting',
		...(!runs && { waits: waits ?? UNUSED }),
		from: [...new Set([...first.thing.from, ...more.thing.from])]
	};
	return { thing, near: Math.max(a.near, b.near), given: a.given || b.given };
}

/** Where loose tables find the thing of a slot: by its family and word, or by the file it uses. */
class Slotted {
	private readonly by = new Map<string, string>();
	private readonly many = new Map<string, string[]>();
	private readonly word = (where: string, key: string) => `${where}/${stem(key.toLowerCase())}`;
	add({ id, family, from }: Thing, key: string): void {
		for (const where of [family, ...from]) this.by.set(this.word(where, key), id);
		this.many.set(family, [...(this.many.get(family) ?? []), id]);
	}
	find(family: string, { key, module }: Seen): string | undefined {
		const all = this.many.get(family) ?? [];
		// The only bus there is, is 'the bus'.
		const only = all.length === 1 && isKind(family, stem(key.toLowerCase())) ? all[0] : undefined;
		return this.by.get(this.word(family, key)) ?? this.by.get(this.word(module.path, key)) ?? only;
	}
}

/** Everything in the modules, each thing once. */
export function gather(modules: readonly Module[]): Thing[] {
	const by = new Map(modules.map((m) => [m.path, m]));
	const all = modules.toSorted((a, b) => +collects(a) - +collects(b)).flatMap(look);
	const named = [...new Set(all.flatMap(({ slot }) => slot?.about?.family ?? []))];
	const out = new Map<string, Draft>();
	const slotted = new Slotted();
	for (const seen of all.toSorted((a, b) => Number(!!b.slot) - Number(!!a.slot))) {
		const family = familyOf(seen, named);
		const draft = record(seen, family, by);
		if (seen.slot) slotted.add(draft.thing, seen.key);
		const id = seen.slot ? draft.thing.id : (slotted.find(family, seen) ?? draft.thing.id);
		const there = out.get(id);
		out.set(id, there ? join(there, draft) : draft);
		if (!isEpisode(seen.row)) continue;
		for (const shot of seen.row.shots) {
			const thing = camera(seen.row, shot, seen.module);
			out.set(thing.id, { thing, near: 3, given: true });
		}
	}
	return [...out.values()].map(({ thing }) => thing);
}
