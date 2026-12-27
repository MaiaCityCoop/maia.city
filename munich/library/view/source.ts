// From the catalogue's records and the slots to the things on the wall. The records are text and
// come first, so the wall stands at once; the code that builds things follows when one is wanted.
import type { Files } from '../../plugs';
import type { Family } from '../../plugs/families';
import { type Facts, fit, type Slot } from '../../plugs/slot';
import { current, nameOf, read, type Thing as Entry } from '../catalogue';
import { type Night, pieceOf, readNight, stepsOf } from '../history';
import { Shelf } from '../search';
import { plain } from '../words';
import type { Source, Thing, Version } from './thing';

/** What a bundler finds by looking into the folders; nobody keeps these lists. */
export type Parts = {
	/** Loaders of plugs/slots/*.ts and plugs/kept/<slot>/<plug>.json, by path. */
	slots: Record<string, () => Promise<unknown>>;
	kept: Files;
	/** What munich/bake/library wrote down, if it did: one record a line. */
	baked?: () => Promise<string>;
	/** Every step of the work, and the address of the one sheet with their pictures. */
	night?: () => Promise<string>;
	sheet?: () => Promise<string>;
	/** Changes with every build, so pictures of older code are not shown. */
	print: string;
};

const OWN = 'own';
/** So many memories stand before a thing; more would be a film strip and no line of versions. */
const MOST = 9;
const isSlot = (one: unknown): one is Slot => !!(one as Slot | null)?.own;
const slotOf = (entry: Entry): string => entry.slot ?? entry.id.replace(/@.*$/, '');
const keyOf = (path: string): string => path.match(/[^/]+\/[^/]+(?=\.json$)/)![0];
const fileOf = (path: string): string => path.replace(/^.*\//, '');

const versionOf = ({ plug, at, says, broke, by }: Entry): Version => ({
	...{ name: plug ?? OWN, at, says, by },
	...(broke && { broke })
});

/** Records of one slot are one thing with its versions, and what runs today comes last. */
export function thingsOf(entries: readonly Entry[]): Thing[] {
	const bySlot = new Map<string, Entry[]>();
	for (const entry of entries) {
		const slot = slotOf(entry);
		bySlot.set(slot, [...(bySlot.get(slot) ?? []), entry]);
	}
	return [...bySlot].map(([slot, all]) => {
		const main = all.find((e) => !e.plug) ?? all.at(-1)!;
		const now = all.find((e) => e.plug && e.state === 'runs') ?? main;
		const older = all.filter((e) => e !== now).sort((a, b) => (a.at < b.at ? -1 : 1));
		return {
			...{ id: slot, name: main.name, family: plain(main.family), says: main.says },
			words: all.flatMap((e) => e.tags).join(' '),
			versions: [...older, now].map(versionOf),
			slot: main.slot,
			seeded: true,
			often: main.often ?? main.places.reduce((sum, p) => sum + p.often, 0),
			// Whole parts have a slot without a dot: they are the city itself, and nothing beside it.
			seen: !!main.slot?.includes('.'),
			places: main.places.toSorted((a, b) => b.often - a.often)
		};
	});
}

/**
 * The first of every family, then the second of each: a boat beside a lime beside a lamp. What the
 * city has most of comes first. Whoever wants one family says so; without a wish the wall is a
 * walk. What has no shape comes last.
 */
export function mingled(things: readonly Thing[]): Thing[] {
	const families = new Map<string, Thing[]>();
	for (const thing of things)
		families.set(thing.family, [...(families.get(thing.family) ?? []), thing]);
	const rows = [...families.values()].map((all) => all.sort((a, b) => b.often - a.often));
	const most = (all: readonly Thing[]) => all.reduce((sum, t) => sum + t.often, 0);
	return rows
		.sort((a, b) => most(b) - most(a))
		.flatMap((all) => all.map((thing, nth) => ({ thing, nth })))
		.sort((a, b) => +b.thing.seen - +a.thing.seen || a.nth - b.nth)
		.map(({ thing }) => thing);
}

/** The steps of the night that touched a thing and of which a picture was kept, evenly picked. */
export function memoriesOf(entry: Entry, night: Night, address: string): Version[] {
	const { sheet } = night;
	if (!sheet) return [];
	const { wide, high, across, files } = sheet;
	const all: [number, number] = [across * wide, Math.ceil(files.length / across) * high];
	const shown = new Set<string>();
	const found = stepsOf(entry, night).flatMap((step): Version[] => {
		const at = step.picture && !shown.has(step.picture) && pieceOf(night, step.picture);
		if (!at) return [];
		shown.add(step.picture!);
		const print = { sheet: address, x: at[0], y: at[1], wide, high, all };
		return [{ name: step.name, at: step.at, says: step.says, print }];
	});
	const few = Math.min(found.length, MOST);
	return Array.from({ length: few }, (_, i) => {
		return found[Math.round((i * (found.length - 1)) / Math.max(few - 1, 1))]!;
	});
}

/** While nothing is baked the slots speak for themselves. */
function entriesOf(all: readonly Family[]): Entry[] {
	return all.flatMap(({ name, own, about }) =>
		Object.keys(own).map((key): Entry => {
			const id = name ? `${name}.${key}` : key;
			return {
				...{ id, slot: id, family: about.family, name: nameOf(name, key) },
				says: '',
				tags: [about.from],
				seasons: ['spring', 'summer', 'autumn', 'winter'],
				...{ places: [], by: 'maia', licence: '', rests: [], at: '', from: [] },
				state: 'runs'
			};
		})
	);
}

class Workshop {
	private readonly slots = new Map<string, Promise<Family[]>>();
	private readonly kept: Map<string, () => Promise<{ default: Facts }>>;

	constructor(private readonly parts: Parts) {
		this.kept = new Map(Object.entries(parts.kept).map(([path, load]) => [keyOf(path), load]));
	}

	private file(path: string): Promise<Family[]> {
		let slots = this.slots.get(path);
		if (!slots) {
			// The families know the whole engine, so they are fetched with the first slot, not before.
			slots = Promise.all([this.parts.slots[path]!(), import('../../plugs/families')]).then(
				([m, { families }]) => families(Object.values(m as object).filter(isSlot))
			);
			this.slots.set(path, slots);
		}
		return slots;
	}

	/** Every slot's code: only for looking at all of them. */
	async families(): Promise<Family[]> {
		const paths = Object.keys(this.parts.slots).sort();
		return (await Promise.all(paths.map((path) => this.file(path)))).flat();
	}

	/** The family of a thing, and its word there. `from` says in which file to look first. */
	async family(id: string, from: readonly string[]): Promise<[Family, string]> {
		const named = new Set(from.map(fileOf));
		const near = Object.keys(this.parts.slots).filter((path) => named.has(fileOf(path)));
		for (const look of [() => near.map((path) => this.file(path)), () => [this.families()]])
			for (const one of (await Promise.all(look())).flat()) {
				const key = one.name ? id.slice(one.name.length + 1) : id;
				if (id === (one.name ? `${one.name}.${key}` : key) && Object.hasOwn(one.own, key))
					return [one, key];
			}
		throw new Error(`nobody shows ${id} yet`);
	}

	async thing(id: string, [family, key]: [Family, string], version: string): Promise<unknown> {
		if (version === OWN) return family.own[key];
		const load = this.kept.get(`${id}/${version}`);
		if (!load) throw new Error(`the version ${version} is not here`);
		return fit(family, (await load()).default);
	}

	/** The records of kept plugs that came after the bake. */
	async facts(): Promise<Record<string, Facts>> {
		const all = [...this.kept].map(async ([path, load]) => [path, (await load()).default] as const);
		return Object.fromEntries(await Promise.all(all));
	}
}

export async function sourceOf(parts: Parts): Promise<Source> {
	const shop = new Workshop(parts);
	const [facts, text] = await Promise.all([shop.facts(), parts.baked?.()]);
	const entries = current(text ? read(text) : entriesOf(await shop.families()), facts);
	const things = mingled(thingsOf(entries));
	const byId = new Map(things.map((thing) => [thing.id, thing]));
	const mains = new Map(entries.filter((e) => !e.plug).map((e) => [slotOf(e), e]));
	const from = (thing: Thing) => mains.get(thing.id)?.from ?? [];
	let shelf: Shelf | undefined;
	return {
		things,
		print: parts.print,
		find(text, family) {
			if (!text.trim()) return things.filter((t) => !family || t.family === family);
			shelf ??= new Shelf(entries);
			const { hits } = shelf.find({ text, limit: entries.length });
			const all = new Set(hits.map((h) => byId.get(slotOf(h.thing))!));
			// The wall is there to look at: what has a shape comes before what only has words.
			const found = [...all].sort((a, b) => +b.seen - +a.seen);
			return found.filter((t) => !family || t.family === family);
		},
		async numbers(thing, version) {
			const at = await shop.family(thing.id, from(thing));
			const { limits } = at[0];
			return limits ? { limits, own: await shop.thing(thing.id, at, version) } : null;
		},
		async show(thing, { version, seed, numbers }) {
			const at = await shop.family(thing.id, from(thing));
			const [family, key] = at;
			if (!family.show) throw new Error(family.about.waits ?? 'nobody shows it yet');
			const made = numbers ?? (await shop.thing(thing.id, at, version));
			const wrong = numbers === undefined ? [] : (family.wrong?.(made) ?? []);
			if (wrong.length) throw new Error(wrong.join('; '));
			thing.seeded = !family.about.alike;
			return family.show(made, seed, key);
		},
		async past(thing) {
			const entry = mains.get(thing.id);
			if (!entry || !parts.night || !parts.sheet) return [];
			const [night, sheet] = await Promise.all([parts.night(), parts.sheet()]);
			return memoriesOf(entry, readNight(night), sheet);
		}
	};
}
