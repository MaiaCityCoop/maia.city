// One mix of plugs, loaded. What is built from it is shared by every mix that would build the same,
// and freed with the last of them. For that, whatever a builder asks for is written down.
import type { Plugs } from './index';
import { type Builder, type Cost, type From, NOTHING, overOf, placeOf, type Slot } from './slot';

type What = { build: Builder<any>; key: string };
type Asked = { slot: Slot<any>; key: string; got: unknown };
/** Something that is built, and what it asked for on the way. */
export type Built = What & { thing: any; asked: Asked[]; inner: Built[]; holders: number };
/** Something this mix wants built, and what it cannot go on without. */
type Job = What & { waits: Set<Job>; done?: Promise<Built> };
/** A plug that has arrived: its thing as a slot wants it, or nothing if it does not fit. */
export type Loaded = (slot: Slot<any>) => unknown;

const alike = (a: What, b: What) => a.build === b.build && a.key === b.key;
const nameOf = ({ build, key }: What) => [build.name || 'a builder', key].filter(Boolean).join(' ');
/** Whether one job waits for another, also through others. */
const leads = (from: Job, to: Job): boolean =>
	from === to || [...from.waits].some((next) => leads(next, to));
/** The question for all rows of a slot at once. */
const ALL = '*';

/** One mix, loaded: every slot has its thing. */
export class Chosen implements From {
	private jobs: Job[] = [];
	private holds: Built[] = [];
	private gone = false;
	readonly use: From['use'];
	readonly table: From['table'];
	readonly make: From['make'];

	constructor(
		private plugs: Plugs,
		private loaded: ReadonlyMap<string, Loaded>
	) {
		({ use: this.use, table: this.table, make: this.make } = this.asking([], []));
	}

	/** The thing that stands in a place. */
	private look(slot: Slot<any>, key: string): unknown {
		if (key === ALL) return this.rows(slot).join();
		return this.loaded.get(placeOf(slot, key))?.(slot) ?? slot.own[key];
	}

	/** The words of all rows of a slot: the city's own, then the new ones that keep the promise. */
	private rows(slot: Slot<any>): string[] {
		const start = `${slot.name}.`;
		const chosen = [...(slot.more ? this.loaded.keys() : [])]
			.filter((place) => place.startsWith(start))
			.map((place) => place.slice(start.length))
			// 'traffic.tram.short' is no row of a slot called 'traffic'.
			.filter((key) => !key.includes('.') && this.look(slot, key) !== undefined);
		return [...new Set([...Object.keys(slot.own), ...chosen.sort()])];
	}

	/** What one builder gets: every question and every inner thing is noted down for it. */
	private asking(asked: Asked[], inner: Built[], me?: Job): From {
		const early = () => {
			if (Object.isFrozen(asked)) throw new Error('ask while you build, not later');
		};
		const note = (slot: Slot<any>, key: string, got: unknown) => {
			early();
			asked.push({ slot, key, got });
		};
		const use = <T>(slot: Slot<T>, key: string): T => {
			const got = this.look(slot, key);
			if (got === undefined) throw new Error(`nothing stands in ${placeOf(slot, key)}`);
			note(slot, key, got);
			return got as T;
		};
		return {
			use,
			table: <T>(slot: Slot<T>) => {
				note(slot, ALL, this.look(slot, ALL));
				return Object.fromEntries(this.rows(slot).map((key) => [key, use(slot, key)]));
			},
			make: async (build, key = '') => {
				early();
				const built = await this.job({ build, key }, me);
				inner.push(built);
				return built.thing;
			}
		};
	}

	private job(what: What, asker?: Job): Promise<Built> {
		let job = this.jobs.find((one) => alike(one, what));
		if (!job) this.jobs.push((job = { ...what, waits: new Set() }));
		if (asker) {
			if (leads(job, asker)) throw new Error(`${nameOf(asker)} and ${nameOf(job)} go in a circle`);
			asker.waits.add(job);
		}
		return (job.done ??= this.build(job));
	}

	/** Whether a thing would come out the same here: all its questions get the same answers. */
	private same = ({ asked, inner }: Built): boolean =>
		asked.every((a) => this.look(a.slot, a.key) === a.got) && inner.every(this.same);

	private async build(job: Job): Promise<Built> {
		const { build, key } = job;
		let built = [...this.plugs.built].find((one) => alike(one, job) && this.same(one));
		if (!built) {
			const [asked, inner]: [Asked[], Built[]] = [[], []];
			const thing = await build(this.asking(asked, inner, job), key);
			built = { build, key, thing, asked, inner, holders: 0 };
			// An answer after this would change nothing that is built, and nobody would know.
			for (const notes of [asked, inner]) Object.freeze(notes);
		}
		this.count(built, 1);
		if (this.gone) this.count(built, -1);
		else this.holds.push(built);
		return built;
	}

	/** Holding a thing holds all inside it. The last one to let go frees it. */
	private count(built: Built, by: 1 | -1): void {
		built.holders += by;
		for (const inner of built.inner) this.count(inner, by);
		if (built.holders) this.plugs.built.add(built);
		else if (this.plugs.built.delete(built)) built.thing?.dispose?.();
	}

	/** Everything that is built for this mix, once each. */
	private all(): Built[] {
		const all = new Set<Built>();
		const walk = (built: Built): void => {
			all.add(built);
			built.inner.forEach(walk);
		};
		this.holds.forEach(walk);
		return [...all];
	}

	/** What a builder was given that somebody chose. */
	private answers(): Asked[] {
		const asked = this.all().flatMap((built) => built.asked);
		return asked.filter(({ slot, key, got }) => key !== ALL && got !== slot.own[key]);
	}

	/** Whether a whole kept part stands here: code that a person has read, and no file. */
	get sealed(): boolean {
		return this.answers().some(({ slot }) => !slot.limits);
	}

	/** The shaders that somebody chose, by their place. */
	shaders(): [place: string, glsl: string][] {
		return this.answers()
			.filter(({ slot }) => (slot.limits as { list?: unknown } | undefined)?.list === 'line')
			.map(({ slot, key, got }) => [placeOf(slot, key), (got as string[]).join('\n')]);
	}

	/** Choices that no builder asked for: a slip of the pen, or a slot the city does not use yet. */
	unasked(): string[] {
		const asked = new Set(
			this.all().flatMap((built) => built.asked.map(({ slot, key }) => placeOf(slot, key)))
		);
		return [...this.loaded.keys()].filter((place) => !asked.has(place));
	}

	/** What the mix asks for: the city's rest, and once each whatever was built. */
	cost(): Cost {
		return this.all().reduce((sum, { thing }) => {
			const cost: Cost = thing?.cost ?? NOTHING;
			return {
				calls: sum.calls + cost.calls,
				triangles: sum.triangles + cost.triangles,
				mb: sum.mb + cost.mb
			};
		}, this.plugs.rest);
	}

	/** In words, what this mix asks too much of; empty when it is fine. */
	over(may: Cost): string {
		const over = overOf(this.cost(), may);
		return over.length ? `this mix asks for too much: ${over.join(', ')}` : '';
	}

	/** Lets go of everything. What no other mix holds leaves the graphics card. */
	drop(): void {
		if (this.gone) return;
		this.gone = true;
		for (const built of this.holds) this.count(built, -1);
	}
}
