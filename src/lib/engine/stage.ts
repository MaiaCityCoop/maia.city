// One picture that moves: a manifest's world on one canvas. show() takes a version, in full or
// changed in a setting, and does again only what differs; draw() shows one of its moments.
import { linkKey, type Loaded, type Manifest } from '../../../api/shared';
import { broke, leave } from './broke';
import type { Shown } from './cut';
import { Carriers, type Ground } from './ground';
import { type Gpu, type Kernel, openKernel } from './kernel';
import { levelsOf, onPhone } from './levels';
import { type LightNow, litBy } from './light';
import { Flight, memory, Pace, type Size, sized } from './pace';
import { PLACE } from './program';
import { Programs, wasmOf } from './programs';
import { ball, slab } from './sample';
import * as s from './scene';
import type { Picture } from './trace';

type Step = {
	doc: string;
	key: string;
	wasm: () => Promise<ArrayBuffer>;
	data: s.StepData;
	seen: Seen;
	/** The ticks asked for last: a picture needs the four around it, and the next one mostly the same. */
	kept: { tick: number; ran: Promise<Float32Array> }[];
};
type Seen = { parts: (number | undefined)[]; materials: (number | undefined)[] };
type Piece = { part: number; own: string; in: string; box: s.Box };
type Grown = Record<string, { part: number; material: number; box: s.Box }>;
type Lit = Pick<s.WorldData, 'sun' | 'sky'> & { floor: number };
type Built = {
	still: Float32Array;
	steps: (Step & { params: Record<string, number> })[];
	lit: Lit;
};

/** Where everything is at one second, and what working that out took. */
export type Moved = { of: Built; places: Float32Array[]; programs: Record<string, number> };

/** What shows a film or a thing moment by moment on a canvas, whatever it is made of. */
export interface Screen<Moment = unknown> {
	exact: Size | null;
	readonly pace: Pace;
	/** What the last show() was made of, in milliseconds (api/shared/engine.ts, Trace). */
	readonly loading?: Record<string, number>;
	/** Whether it can take another picture. */
	readonly free: boolean;
	/** Why it can show nothing any more, if so: only a new one can. */
	readonly gone?: string | null;
	at(second: number, cover?: boolean): Promise<Moment | null>;
	draw(
		moment: Moment,
		shown: Shown,
		most?: Size
	): (Pick<Picture, 'programs' | 'work'> & { gpu: Promise<number> }) | null;
	passes(): Record<string, number>;
	close(): void;
}

export class Stage implements Screen<Moved> {
	#flight = new Flight();
	/** Which of the look's passes this device draws. */
	pace = new Pace(memory);
	/** Pictures of just this size, whatever the page shows: for a file. */
	exact: Size | null = null;
	#programs = new Programs();
	#numbers = { parts: new s.Numbers(), materials: new s.Numbers() };
	/** What the kernel holds already, by the slot it is in, and what it was made from. */
	#grown = new Map<string, { name: string; boxes: Piece[] }>();
	#made = new Map<string, string>();
	#built: Built | null = null;
	/** The look's settings as the world has them, and as the kernel has them. */
	#look = { own: {} as Record<string, number>, sent: '', apart: '' };
	#passes: string[] = [];
	loading = { grown: 0, kernel: 0, first: 0 };
	/** What carries somebody who walks through the world, where it says what does. */
	ground: Ground | null = null;
	#carriers = new Carriers();
	/** Why the kernel broke. After that it answers nothing sensible, so this is said instead. */
	#broken: Error | null = null;

	private constructor(
		private canvas: HTMLCanvasElement,
		private kernel: Kernel,
		private gpu: Gpu,
		private say: (line: string) => void
	) {}

	/** Asks the kernel. What it refuses it says as text; an Error is its own end, told with `at`. */
	#ask(what: (kernel: Kernel) => void, at = 'a picture') {
		if (this.#broken) throw this.#broken;
		const began = performance.now();
		try {
			what(this.kernel);
			this.loading.kernel += performance.now() - began;
		} catch (e) {
			if (!(e instanceof Error)) throw new Error(String(e));
			this.#broken = broke(at, e);
			throw this.#broken;
		}
	}

	static async open(canvas: HTMLCanvasElement, say: (line: string) => void) {
		const kernel = await openKernel(canvas);
		return new Stage(canvas, kernel, kernel.gpu(), say);
	}

	/** A material in its slot: the same slot has the same number, whatever is in it now. */
	#material(slot: string, text: string, values: Record<string, number> = {}): number {
		const id = this.#numbers.materials.of(slot);
		const now = JSON.stringify([text, values]);
		if (this.#made.get(slot) === now) return id;
		this.#ask(
			(k) => k.material(id, text, Object.keys(values), new Float32Array(Object.values(values))),
			`material ${slot}`
		);
		this.#made.set(slot, now);
		return id;
	}
	#surface(m: Manifest, slot: string, data: s.MaterialData): number {
		const shader = s.linked(m, data.shader);
		return this.#material(slot, shader.files['surface.wgsl'], s.settings(shader, data.params));
	}

	/** The light and the passes; a world without a look has the kernel's plain one. */
	#looks(m: Manifest, data?: s.MaterialData) {
		const program = data && s.linked(m, data.shader);
		const values = data && program ? s.settings(program, data.params) : {};
		const { passes = [], apart = '' } = program ? s.dataOf<s.ProgramData>(program) : {};
		const texts = passes.map((p) => program?.files[p.file] ?? '');
		const light = program?.files['light.wgsl'] ?? '';
		this.#look.own = values;
		const now = JSON.stringify([light, values, passes, texts, apart]);
		if (this.#made.get('look') === now) return;
		this.#ask(
			(k) =>
				k.look(
					light,
					Object.keys(values),
					new Float32Array(Object.values(values)),
					texts,
					new Float32Array(passes.map((p) => p.size)),
					new Uint32Array(passes.map((p) => p.level)),
					apart
				),
			'the look'
		);
		this.#made.set('look', now);
		this.#look.sent = JSON.stringify(values);
		this.#look.apart = apart;
		this.#passes = passes.map((p) => p.file.replace(/\.wgsl$/, ''));
		this.pace = new Pace(memory);
	}

	/** An asset's parts by name, each with its material, on the kernel. Another version of the same
	 * asset takes the place of the one before, so trying settings out leaves nothing behind. */
	async #asset(m: Manifest, at: string, asset: Loaded): Promise<Grown> {
		const data = s.dataOf<s.AssetData>(asset);
		const program = s.linked(m, data.program);
		const { parts, materials } = s.dataOf<s.ProgramData>(program);
		const params = s.settings(program, data.params);
		const { key, wasm } = await wasmOf(program, this.say);
		const name = JSON.stringify([key, data.seed, params, this.#carriers.of(at)]);
		let grown = this.#grown.get(at);
		if (grown?.name !== name) {
			const input = { seed: data.seed, tick: 0, params, text: '' };
			const { answer, ms } = await this.#programs.run(key, wasm, input);
			this.loading.grown += ms;
			if (!('parts' in answer)) throw new Error(`${program.title} grows nothing`);
			const boxes = levelsOf(answer.parts, onPhone()).map((levels) => {
				const [p] = levels;
				const part = this.#numbers.parts.of(`${at} ${parts[p.name]}`);
				const bytes = levels.reduce((n, l) => n + l.corners.byteLength + l.faces.byteLength, 0);
				const which = `part ${parts[p.name]} of ${program.id}, ${bytes} bytes`;
				const [corners, faces] = [levels.map((l) => l.corners), levels.map((l) => l.faces)];
				this.#ask((k) => k.part(part, corners, faces), which);
				this.#carriers.grew(`${at} ${parts[p.name]}`, p);
				return { part, own: parts[p.name], in: materials[p.material], box: s.boxOf(p.corners) };
			});
			grown = { name, boxes };
			this.#grown.set(at, grown);
		}
		const all: Grown = {};
		for (const { part, own, in: slot, box } of grown.boxes) {
			const surface = data.materials[slot];
			if (!surface) throw new Error(`${asset.title} has no material ${slot}`);
			all[own] = { part, material: this.#surface(m, `${at} ${slot}`, surface), box };
		}
		return all;
	}

	/** All that a world is made of, asked for at once: one waits for another's file no longer. */
	async #ahead(m: Manifest, world: s.WorldData) {
		const used = new Set([...world.nodes, ...world.steps].map(({ asset }) => asset));
		const links = [...used].map((name) => world.assets[name]);
		const assets = new Map(links.map((link) => [linkKey(link), s.linked(m, link)]));
		await Promise.all([
			...[...assets].map(([at, doc]) => this.#asset(m, at, doc)),
			...world.steps.map((step) => wasmOf(s.linked(m, step.program), this.say))
		]);
	}

	/** Makes everything this world needs; what was there before stays until all of it is. */
	async show(m: Manifest, world: s.WorldData) {
		this.loading = { grown: 0, kernel: 0, first: 0 };
		this.#looks(m, world.look);
		const carrying = s.carrying(world);
		this.#carriers.want(carrying);
		await this.#ahead(m, world);
		this.ground = this.#carriers.ground(carrying);
		const still: number[] = [];
		const steps: Built['steps'] = [];
		for (const node of world.nodes) {
			const link = world.assets[node.asset];
			const parts = await this.#asset(m, linkKey(link), s.linked(m, link));
			for (const name of node.parts)
				if (parts[name]) still.push(...s.standing(parts[name].part, parts[name].material, node));
		}
		for (const data of world.steps) {
			const link = world.assets[data.asset];
			const doc = s.linked(m, link);
			const parts = await this.#asset(m, linkKey(link), doc);
			const { materials } = s.dataOf<s.AssetData>(doc);
			const program = s.linked(m, data.program);
			const names = s.dataOf<s.ProgramData>(program);
			const seen = {
				parts: names.parts.map((name) => parts[name]?.part),
				materials: names.materials.map(
					(name) => materials[name] && this.#surface(m, `${linkKey(link)} ${name}`, materials[name])
				)
			};
			steps.push({
				...(await wasmOf(program, this.say)),
				doc: program.id,
				data,
				seen,
				kept: [],
				params: s.settings(program, data.params)
			});
		}
		const { sun, sky } = world;
		const floor = this.#surface(m, 'floor', world.floor);
		const lit = { sun, sky, floor };
		if (!this.#built) await this.#first(lit, [...still, ...s.eachOnce(steps.map((p) => p.seen))]);
		this.#built = { still: new Float32Array(still), steps, lit };
	}

	/** One small picture of all there is, from so far off that nothing is left out, while the page still
	 * says that it is loading. Without it a film stops where something comes in for the first time. */
	async #first(lit: Lit, places: number[]) {
		const began = performance.now();
		const camera = new Float32Array([...[0, 170, 190], ...[0, 0, 0], ...[90, 1, 0]]);
		// Once with each of the shaders that the look's own numbers may call for, and last as it is.
		const { apart } = this.#look;
		const ends = apart ? [0, 1].map((n) => ({ [`look.${apart}`]: n })) : [];
		for (const now of [...ends, {}]) {
			this.#light(lit, now);
			this.#ask((k) => k.draw(320, 180, camera, new Float32Array(places), 0, true));
		}
		await this.#finished();
		this.loading.first = performance.now() - began;
	}

	/** One surface alone, on a ball and a slab; answers how wide and high they stand. */
	surface(m: Manifest, shader: Loaded) {
		this.#looks(m);
		const material = this.#surface(m, 'sample', { shader: s.linkOf(m, shader), params: {} });
		const parts = { ball: ball(), slab: slab() };
		const still = Object.entries(parts).flatMap(([name, { corners, faces }], i) => {
			const part = this.#numbers.parts.of(`sample ${name}`);
			this.#ask((k) => k.part(part, [corners], [faces]));
			return s.standing(part, material, { place: [i ? 0.75 : -0.75, i ? 0 : 0.5, 0] });
		});
		const floor = this.#material('floor', s.PLAIN_FLOOR);
		this.#built = { still: new Float32Array(still), steps: [], lit: { ...s.STUDIO, floor } };
		return { width: 3.2, height: 1, large: false };
	}

	/** One asset alone: the parts named, side by side or as the one thing they are; answers how wide and high they stand. */
	async lay(m: Manifest, asset: Loaded, names: readonly string[], most: number) {
		const { look, whole } = s.dataOf<s.AssetData>(asset);
		this.#looks(m, look);
		const parts = await this.#asset(m, asset.id, asset);
		let chosen = names.map((name) => parts[name]).filter((p) => p !== undefined);
		// Of small things only the first few, of a large one all of it.
		if (!whole && (!s.row(chosen.map((p) => p.box)).large || chosen.length === 1))
			chosen = chosen.slice(0, most);
		const boxes = chosen.map((p) => p.box);
		const { places, width, height, large } = s.row(boxes, whole);
		const still = chosen.flatMap((p, i) =>
			s.standing(p.part, p.material, { place: places[i], around: large })
		);
		const floor = this.#material('floor', s.PLAIN_FLOOR);
		this.#built = { still: new Float32Array(still), steps: [], lit: { ...s.STUDIO, floor } };
		return { width, height, large };
	}

	/** Where a program has everything at one of its ticks, sixty of which are a second. */
	#tick(step: Built['steps'][number], tick: number, took: Record<string, number>) {
		const { doc, key, wasm, data, params, seen, kept } = step;
		const known = kept.find((k) => k.tick === tick);
		if (known) return known.ran;
		const input = { seed: 1, tick, params, text: data.text };
		const ran = this.#programs.run(key, wasm, input).then(({ answer, ms }) => {
			took[doc] = (took[doc] ?? 0) + ms;
			if (!('places' in answer)) throw new Error(`${data.id} places nothing`);
			return s.rebased(answer.places, seen.parts, seen.materials, data.place);
		});
		step.kept = [...kept.slice(-5), { tick, ran }];
		return ran;
	}

	/** Where everything is at one of the world's seconds; null while there is no world. */
	async at(second: number): Promise<Moved | null> {
		const of = this.#built;
		if (!of) return null;
		const programs: Record<string, number> = {};
		// In slow motion a tick lasts many pictures: between two of them everything glides.
		const now = Math.max(second * 60, 0);
		const tick = Math.floor(now + 1e-3);
		const part = now - tick;
		const places = await Promise.all(
			of.steps.map(async (step) => {
				const ask = (n: number) => this.#tick(step, Math.max(tick + n, 0), programs);
				if (part <= 1e-3) return ask(0);
				return s.between(await Promise.all([ask(-1), ask(0), ask(1), ask(2)]), part);
			})
		);
		return { of, places, programs };
	}

	get gone() {
		if (this.#broken) return this.#broken.message;
		const why = this.kernel.lost();
		return why === undefined ? null : `The GPU went away (${why})`;
	}
	/** Whether the GPU can take another picture. */
	get free() {
		return !this.#flight.full;
	}
	/** Draws it at once, so that it is on time whatever the programs took; gpu once the GPU is done.
	 * Null when another world has been put up since. */
	draw({ of, places, programs }: Moved, shown: Shown, most?: Size): ReturnType<Screen['draw']> {
		if (of !== this.#built) return null;
		this.#light(of.lit, shown.light);
		const work = this.#picture(of.still, places, shown, most);
		return { programs, work, gpu: this.#finished() };
	}

	/** The GPU's milliseconds for the picture just handed over. */
	#finished(): Promise<number> {
		const end = this.#flight.begin(performance.now());
		return new Promise((done) => this.#ask((k) => k.finished(() => done(end(performance.now())))));
	}

	/** How long the GPU took for each pass of a picture not long ago, where the browser says so. */
	passes(): Record<string, number> {
		let took = new Float32Array();
		this.#ask((k) => (took = new Float32Array(k.times())));
		const names = ['shadow', 'facts', 'light', ...this.#passes];
		return Object.fromEntries(
			[...took].flatMap((ms, i) => (ms && names[i] ? [[names[i], ms]] : []))
		);
	}

	/** The world's light, or what a film makes of it at this moment. */
	#light({ floor, ...world }: Lit, now: LightNow = {}) {
		const { sun, sky, look } = litBy(world, this.#look.own, now);
		this.#ask((k) => k.light(sun.height, sun.turn, sun.strength, sun.warmth, sky.strength, floor));
		const sent = JSON.stringify(look);
		if (sent === this.#look.sent) return;
		this.#ask((k) => k.tune(new Float32Array(Object.values(look))));
		this.#look.sent = sent;
	}

	#picture(still: Float32Array, moved: Float32Array[], { second, camera }: Shown, most?: Size) {
		const all = new Float32Array(still.length + moved.reduce((n, p) => n + p.length, 0));
		all.set(still);
		let at = still.length;
		for (const p of moved) {
			all.set(p, at);
			at += p.length;
		}
		if (all.length % PLACE) throw new Error('A place is not whole');
		const [w, h] = sized(this.canvas, this, most);
		const eye = new Float32Array([...camera, second]);
		let triangles = 0;
		this.#ask((k) => {
			k.draw(w, h, eye, all, this.pace.level, false);
			triangles = k.drawn();
		});
		return { places: all.length / PLACE, triangles };
	}

	close() {
		this.#built = null;
		this.#programs.close();
		leave(this.kernel, this.gpu, this.#broken);
	}
}
