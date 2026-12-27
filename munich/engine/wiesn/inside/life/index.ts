// The people of one hall: guests on every bench, those who serve them, the band, and a litre of
// beer in front of nearly everybody. The halls take them as they are,
//
//   new Halls(renderer, height, peopled)
//
// and a hall is filled a few milliseconds at a time once it stands. Everything follows from
// frame.time and the hour: the same second always shows the same picture.
import { Frustum, Group, Matrix4, Vector3 } from 'three';
import type { Folk, Inner, Moment } from '..';
import type { Quality } from '../../../part';
import { luck } from '../tables';
import { type Service, writes } from '../../visit/serve';
import { tab } from '../../visit/tab';
import { closeChest, holdChest } from './chest';
import { clip, ROUND, SLOT } from './clips';
import { type Gathered, gather } from './gather';
import { KIND } from './glass.glsl';
import {
	bandAt,
	fullAt,
	type Guest,
	hallClock,
	levelOf,
	merryAt,
	type Now,
	nowOf,
	tableStands,
	turnAt
} from './when';
import { isHere } from './who';

export { type Music, musicAt } from './when';

/** The most that are drawn as the closest, fine, plain and small models, and the metres up to which. */
export const MOST: Record<Quality, readonly [number, number, number, number]> = {
	high: [6, 16, 70, 620],
	medium: [3, 10, 40, 300],
	low: [1, 5, 18, 110]
};
const REACH = [3.2, 7.5, 16, 32] as const;
const BINS = 140;

class HallLife implements Folk {
	readonly object = new Group();
	private readonly due: Float64Array;
	private readonly spots: Float32Array;
	private readonly bins = new Uint32Array(BINS);
	private readonly seen: Uint32Array;
	/** What those without a table do right now. */
	private readonly doing: Uint8Array;
	private readonly off: Float32Array;
	private readonly view = new Frustum();
	private readonly lens = new Matrix4();
	private readonly at = new Vector3();
	private last = Number.NaN;
	private hour = -1;
	private awake = 0;
	/** She who brings the walker's litre, what she was last told, and the last toast with them. */
	private readonly server: number;
	private told?: Service;
	private toasted: number | null = null;

	constructor(private readonly own: Gathered) {
		holdChest();
		const { souls, hall, bodies, far, glasses, food } = own;
		this.server = souls.findIndex((s) => s.round?.serves);
		const n = souls.length;
		this.due = new Float64Array(n);
		this.spots = new Float32Array(n * 3);
		souls.forEach((s, i) => this.spots.set([s.x, s.y + 0.95, s.z], i * 3));
		this.seen = new Uint32Array(n);
		this.doing = new Uint8Array(n);
		this.off = new Float32Array(n);
		// People and glasses stand in the city's metres already: nothing moves them any more.
		const people = new Group();
		people.matrixWorldAutoUpdate = false;
		people.add(bodies.mesh, far.mesh, ...glasses.meshes);
		this.object.add(people, ...food.meshes);
		this.object.name = `guests of ${hall.tent.name}`;
	}

	/** Writes down what everybody does whose turn is over; all of them after a cut. */
	private think(t: number, hour: number, all: boolean): void {
		const { due } = this;
		const { souls, now } = this.own;
		const data = now.image.data as unknown as Float32Array;
		let some = false;
		for (let i = 0; i < souls.length; i++) {
			// The clock goes round: whatever is due long from now was due before it did.
			const left = (due[i]! - t + ROUND) % ROUND;
			if (!all && left > 0 && left < ROUND / 2) continue;
			const s = souls[i]!;
			some = true;
			if (!s.guest) {
				const level = Math.round(63 * (0.35 + 0.6 * luck(s.seed, 81)));
				const own = hour < 17 ? (s.early ?? s.clip) : s.clip;
				const band = bandAt(t, hour);
				const rests = s.does === 'play' && !band.plays ? -1 : 0;
				this.doing[i] = own;
				data.set([own * 65, rests, rests, level * 65], i * 4);
				due[i] = band.until % ROUND;
				continue;
			}
			const { a, b } = this.joined(s.guest, t, hour) ?? nowOf(s.guest, t, hour);
			const full = (at: number) => Math.round(63 * levelOf(s.guest!, at, hour));
			const wrapped = (v: number) => ((v % ROUND) + ROUND) % ROUND;
			const levels = full(a.from + 0.5) + 64 * full(b.from + 0.5);
			data.set([a.clip + 64 * b.clip, wrapped(a.from), wrapped(b.from), levels], i * 4);
			due[i] = b.from + (b.to - b.from) * 0.56;
			if (due[i]! > ROUND) due[i]! -= ROUND;
		}
		if (some) now.needsUpdate = true;
	}

	/** A table drinks with the walker who has raised a glass to them. */
	private joined(g: Guest, t: number, hour: number): Now | null {
		const { toasted } = this;
		if (toasted === null || g.child || g.table !== tab.cup?.place.table) return null;
		const from = hallClock(g.hall, toasted) + 0.25 * luck(g.seed, 91);
		const since = (t - from + ROUND) % ROUND;
		if (since > SLOT) return null;
		const name = tableStands(g.hall, g.table, hour) ? 'toasts' : 'toast';
		const now = { clip: clip(name), from, to: from + SLOT };
		if (since < SLOT * 0.55) return { a: turnAt(g, from - 1.3, hour), b: now };
		return { a: now, b: { ...turnAt(g, from + SLOT + 1.3, hour), from: from + SLOT } };
	}
	/** True when somebody has just raised a glass: then their table thinks again at once. */
	private asked(time: number): boolean {
		const at = tab.toastAt(this.own.hall, tab.cup?.place.table ?? -1);
		const now = at !== null && time >= at && time < at + SLOT ? at : null;
		const anew = now !== null && now !== this.toasted;
		this.toasted = now;
		return anew;
	}
	/** The waitress with the walker's litre is there from their word until she has gone again. */
	private serves(time: number): void {
		const { souls, hall, ways, map, place } = this.own;
		const { service } = tab.cup ?? {};
		const she = souls[this.server];
		if (!she) return;
		const there = service?.hall === hall && time > service.begins && time < service.ends;
		she.rank = there ? -1 : 2;
		if (!there || service === this.told) return;
		this.told = service;
		const put = (x: number, y: number, z: number) => {
			const { x: a, y: b, z: c } = this.at.set(x, y, z).applyMatrix4(place);
			return [a, b, c] as const;
		};
		writes(service!, ways, she.round!.start, put);
		map.needsUpdate = true;
	}

	/** Where the walkers are; the same sum as in person.glsl.ts. */
	private walk(t: number): void {
		const { spots } = this;
		const { souls, ways } = this.own;
		for (let i = 0; i < souls.length; i++) {
			const r = souls[i]!.round;
			if (!r) return;
			const s = ((r.offset + r.pace * t) / r.step) % r.count;
			const at = (r.start + Math.floor(s)) * 4;
			spots[i * 3] = ways[at]!;
			spots[i * 3 + 1] = ways[at + 1]! + 0.95;
			spots[i * 3 + 2] = ways[at + 2]!;
		}
	}

	update({ frame, eye }: Moment): void {
		const { hour } = frame.air;
		const t = hallClock(this.own.hall.n, frame.time);
		const cut =
			!frame.dt || Math.abs(frame.time - this.last) > 1 || Math.abs(hour - this.hour) > 0.05;
		const same = frame.time === this.last && hour === this.hour;
		this.last = frame.time;
		this.hour = hour;
		this.own.clock.value = t;
		// Red cheeks and laughing do not wait for the evening: a litre at noon is a litre.
		this.own.merry.value = Math.min(merryAt(hour) / 0.6 + 0.45 * fullAt(hour), 1);
		const anew = this.asked(frame.time);
		if (!same) this.think(t, hour, cut || anew);
		this.serves(frame.time);
		this.walk(t);
		this.choose(frame, fullAt(hour));
		this.own.food.update(eye, hour);
		this.wake(eye.z > 5);
	}

	/** From the street one kind more is shown in every frame, or all their programs would have to be
	 * made in the same one. */
	private wake(gently: boolean): void {
		this.awake = gently ? this.awake + 1 : 99;
		const { bodies, far, glasses, food } = this.own;
		[far.mesh, bodies.mesh, ...glasses.meshes, ...food.meshes].forEach((mesh, i) => {
			if (i >= this.awake) mesh.visible = false;
		});
	}

	private choose({ camera, quality }: Moment['frame'], full: number): void {
		const { spots, bins, seen, off, at } = this;
		const { souls, bodies, far, glasses } = this.own;
		this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.view.setFromProjectionMatrix(this.lens);
		const { planes } = this.view;
		const eye = camera.position;
		bins.fill(0);
		let n = 0;
		for (let i = 0; i < souls.length; i++) {
			if (!isHere(souls[i]!, full, this.hour)) continue;
			at.set(spots[i * 3]!, spots[i * 3 + 1]!, spots[i * 3 + 2]!);
			if (planes.some((p) => p.distanceToPoint(at) < -1.5)) continue;
			const metres = at.distanceTo(eye);
			seen[n] = i;
			off[n++] = metres;
			bins[Math.min(Math.floor(metres * 4), BINS - 1)]!++;
		}
		const most = MOST[quality];
		const limits = most.map((m, k) => this.within(m, REACH[k]!)) as [
			number,
			number,
			number,
			number
		];
		// On a phone the gold far away is left to the small pictures.
		const sight = quality === 'low' ? 24 : 200;
		bodies.mesh.begin();
		far.begin();
		glasses.begin();
		for (let k = 0; k < n; k++) {
			const [i, d] = [seen[k]!, off[k]!];
			const less = d < limits[0] ? 0 : d < limits[1] ? 1 : d < limits[2] ? 2 : 3;
			if (less < 3 || d < limits[3]) bodies.put(i, less);
			else far.put(i);
			if (d < sight) this.pour(i, d);
		}
		bodies.mesh.end();
		far.end();
		glasses.end();
	}
	/** The distance within which there are at most so many, and never more than `far`. */
	private within(most: number, far: number): number {
		let sum = 0;
		for (let b = 0; b < BINS; b++) if ((sum += this.bins[b]!) > most) return Math.min(b / 4, far);
		return far;
	}
	private get given(): boolean {
		return this.last >= (tab.cup?.service.comes ?? Infinity);
	}
	private pour(i: number, d: number): void {
		const { souls, glasses } = this.own;
		const s = souls[i]!;
		if (s.guest) {
			glasses.put(i, s.child ? KIND.lemonade : KIND.own, d);
			if (this.hour > 13 && d < 30 && luck(s.seed, 82) < 0.13) glasses.put(i, KIND.empty, d);
		} else if (this.doing[i] === LADEN)
			// The last of hers is the walker's, from the moment she puts it down.
			for (let k = 0; k < (i === this.server && this.given ? 9 : 10); k++)
				glasses.put(i, KIND.carried + k, d);
		else if (WITH_GLASS.has(this.doing[i]!)) glasses.put(i, KIND.own, d);
	}
	/** What is drawn right now, for the gate and the report. */
	get shown() {
		const { bodies, far, glasses } = this.own;
		const { used, lost } = bodies.mesh;
		return { chunks: used, lost, pictures: far.count, ...glasses.shown };
	}
	dispose(): void {
		for (const it of this.own.kept) it.dispose();
		closeChest();
	}
}
const LADEN = clip('laden');
const WITH_GLASS = new Set(['chat', 'stroll', 'draw'].map(clip));

/** Fills a hall. Should the city's people change so that they can no longer be posed here, the hall
 * stays empty and the city goes on; gates/wiesn-life.test.ts then fails. */
export function* peopled(inner: Inner): Generator<void, Folk> {
	try {
		return new HallLife(yield* gather(inner));
	} catch (error) {
		console.error(`nobody comes to ${inner.hall.tent.name}:`, error);
		return { object: new Group(), update() {}, dispose() {} };
	}
}
export type { HallLife };
