// The lanterns between the tables along the water, and strings of bulbs from tree to tree. Their
// light is laid over the finished picture by the city's own step for street lamps.
import { Group, Mesh } from 'three';
import { halos, LampLight } from '../../people/lamplight';
import { LIGHT_AT } from '../../people/models/lamps';
import { chance } from '../../people/random';
import { PER_THING } from '../../people/thing-glsl';
import type { Things } from '../../people/things';
import type { Frame } from '../../part';
import type { LakeKit } from '../parts';
import { canopies } from './cover';
import { floorAt } from './floor';
import { type Item, Lot } from './lots';
import { Mould, type V3 } from './mould';
import { place, SETS } from './plan';
import { HUTS } from './site';
import { lamplit, painted } from './skins';
import { GARDEN_TREES } from './trees';
import { off } from '../../render/off';

const HIGH = 3.25;

/** A four-sided lantern on a pole, as on the photographs: wider at the top, a hat on it. */
export function lantern(): { iron: Mould; milk: Mould } {
	const [iron, milk] = [new Mould(), new Mould()];
	iron.tint = [0.75, 0.82, 0.78];
	iron.turned(
		[0, 0, 0],
		[
			[0.075, 0],
			[0.07, 0.75],
			[0.05, 0.8],
			[0.043, HIGH - 0.12],
			[0.07, HIGH - 0.08],
			[0.05, HIGH]
		],
		8,
		true
	);
	iron.tint = [0.32, 0.34, 0.34];
	const [low, high, y0, y1] = [0.125, 0.215, HIGH + 0.02, HIGH + 0.46];
	const corner = (i: number, r: number, y: number): V3 => {
		const a = Math.PI / 4 + (i * Math.PI) / 2;
		return [Math.cos(a) * r * Math.SQRT2, y, Math.sin(a) * r * Math.SQRT2];
	};
	for (let i = 0; i < 4; i++) {
		iron.tube([corner(i, low, y0), corner(i, high, y1)], 0.013, 4);
		for (const [r, y] of [
			[low, y0],
			[high, y1]
		] as const)
			iron.tube([corner(i, r, y), corner(i + 1, r, y)], 0.014, 4);
		milk.quad(
			corner(i + 1, low, y0),
			corner(i, low, y0),
			corner(i, high, y1),
			corner(i + 1, high, y1)
		);
		// The hat swings out over the glass and up to a knob.
		const [brim, neck] = [0.275, 0.085];
		iron.quad(
			corner(i + 1, brim, y1),
			corner(i, brim, y1),
			corner(i, neck, y1 + 0.15),
			corner(i + 1, neck, y1 + 0.15)
		);
		iron.quad(
			corner(i, brim, y1),
			corner(i + 1, brim, y1),
			corner(i + 1, 0.01, y1 - 0.01),
			corner(i, 0.01, y1 - 0.01)
		);
	}
	iron.turned(
		[0, y1 + 0.13, 0],
		[
			[0.09, 0],
			[0.085, 0.06],
			[0.02, 0.1],
			[0.028, 0.14],
			[0.001, 0.18]
		],
		8
	);
	return { iron, milk };
}

/** One lantern in every fourth gap between two benches, at the end towards the water. */
export const LANTERNS: readonly Item[] = (() => {
	const front = SETS.filter((t) => t.zone === 'front').sort((a, b) => a.z - b.z);
	const out: Item[] = [];
	for (const t of front)
		for (const side of [0.97, -0.97]) {
			const [x, z] = place(t, -0.75, side);
			if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 7.4)) continue;
			const clear = SETS.every((o) => {
				const [dx, dz] = [x - o.x, z - o.z];
				const [c, s] = [Math.cos(o.turn), Math.sin(o.turn)];
				return Math.abs(dx * c + dz * s) > 1.18 || Math.abs(-dx * s + dz * c) > 0.84;
			});
			if (clear) out.push({ x, y: floorAt(x, z), z, turn: t.turn });
		}
	return out;
})();

/** Strings from trunk to trunk, as pairs of ends, and how far each one hangs through. */
type Line = { a: V3; b: V3; sag: number };
export const STRINGS: readonly Line[] = (() => {
	const out: Line[] = [];
	const used = new Map<number, number>();
	GARDEN_TREES.forEach((a, i) =>
		GARDEN_TREES.forEach((b, j) => {
			const far = Math.hypot(a.x - b.x, a.z - b.z);
			if (j <= i || far < 5 || far > 11.5) return;
			if ((used.get(i) ?? 0) > 2 || (used.get(j) ?? 0) > 2) return;
			used.set(i, (used.get(i) ?? 0) + 1);
			used.set(j, (used.get(j) ?? 0) + 1);
			const end = (t: typeof a, n: number): V3 => [
				t.x,
				floorAt(t.x, t.z) + 3.7 + chance(n, 5) * 0.5,
				t.z
			];
			out.push({ a: end(a, i * 32 + j), b: end(b, j * 32 + i), sag: far * 0.055 });
		})
	);
	return out;
})();
const hang = ({ a, b, sag }: Line, t: number): V3 => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
	a[2] + (b[2] - a[2]) * t
];

function bulbs(): { cable: Mould; items: Item[] } {
	const cable = new Mould();
	cable.tint = [0.1, 0.1, 0.1];
	const items: Item[] = [];
	STRINGS.forEach((line, n) => {
		cable.tube(
			Array.from({ length: 13 }, (_, i) => hang(line, i / 12)),
			0.007,
			3
		);
		const long = Math.hypot(line.a[0] - line.b[0], line.a[2] - line.b[2]);
		const count = Math.floor(long / 0.62);
		for (let i = 1; i < count; i++) {
			const [x, y, z] = hang(line, i / count);
			// Here and there one is out.
			const tint =
				chance(n * 64 + i, 9) < 0.05 ? ([0.05, 0.6, 0.6] as const) : ([1, 1, 1] as const);
			items.push({ x, y: y - 0.02, z, turn: 0, tint });
		}
	});
	return { cable, items };
}

/** A pear-shaped bulb under its socket. */
function bulb(): Mould {
	const m = new Mould();
	m.tint = [0.02, 0.02, 0.02];
	m.turned(
		[0, -0.05, 0],
		[
			[0.02, 0],
			[0.018, 0.06]
		],
		6
	);
	m.tint = [1, 1, 1];
	return m.turned(
		[0, -0.14, 0],
		[
			[0.001, 0],
			[0.03, 0.012],
			[0.04, 0.042],
			[0.03, 0.075],
			[0.018, 0.092]
		],
		8
	);
}

type Lamp = { kind: string; x: number; y: number; z: number; heading: number; extra: number };

/** Tubes behind the lintels of the stalls, one for every three metres of counter: they light who
 * waits there. And a small lamp under every second umbrella. Neither is seen itself. */
function hidden(): Lamp[] {
	const out: Lamp[] = [];
	const add = (x: number, z: number, high: number, extra: number) =>
		out.push({ kind: 'hung', x, y: floorAt(x, z) + high + 0.7, z, heading: 0, extra });
	for (const { x, z, wide, deep } of HUTS) {
		for (let u = -wide / 2 + 1.5; u < wide / 2; u += 3) add(x + u, z + deep / 2 + 0.5, 2, 0.05);
		for (let u = -deep / 2 + 1.5; u < deep / 2; u += 3) add(x - wide / 2 - 0.5, z + u, 2, 0.05);
	}
	canopies().forEach(({ x, z }, i) => i % 2 || add(x, z, 2.1, 0.15));
	return out;
}

/** Lamps in the shape the city's light step reads: a kind, a place, and the hour they come on. */
function asThings(more: readonly Lamp[] = []): Things {
	const list: Lamp[] = [];
	for (const { x, y, z } of LANTERNS)
		list.push({
			kind: 'candelabra',
			x,
			y: y + HIGH + 0.2 - LIGHT_AT.candelabra,
			z,
			heading: 0,
			extra: 0.1
		});
	for (const line of STRINGS) {
		const [x, y, z] = hang(line, 0.5);
		list.push({ kind: 'hung', x, y: y + 0.6, z, heading: 0, extra: 0.2 });
	}
	list.push(...more);
	const rows = new Float32Array(list.length * PER_THING * 4);
	list.forEach((l, i) => rows.set([l.x, l.y, l.z, l.heading], i * PER_THING * 4));
	return { list, rows } as unknown as Things;
}

/** The city's lamps stand ten metres up; these hang low over the tables and need far less. */
function dimmed(light: LampLight): LampLight {
	const { geometry } = (light as unknown as { mesh: Mesh }).mesh;
	const [at, how] = [geometry.getAttribute('at'), geometry.getAttribute('how')];
	for (let i = 0; i < how.count; i++) {
		const [strong, far] =
			i < LANTERNS.length ? [19, 13] : i < LANTERNS.length + STRINGS.length ? [11, 10] : [7, 6.5];
		how.setX(i, strong);
		at.setW(i, far);
	}
	return light;
}

export class Lights {
	readonly object = new Group();
	private readonly lots: Lot[];
	private readonly halo: Mesh;
	private readonly lines: Mesh;
	/** Takes the light step out of the picture again. */
	private readonly leave: () => void;

	constructor(kit: Pick<LakeKit, 'pass'>) {
		const { iron, milk } = lantern();
		const metal = painted(0x59635d, 0.42, 0.2);
		const { cable, items } = bulbs();
		this.lots = [
			new Lot([...LANTERNS], [{ shape: iron.geometry(), until: 400 }], metal),
			new Lot([...LANTERNS], [{ shape: milk.geometry(), until: 400 }], lamplit(7), { cast: false }),
			new Lot(items, [{ shape: bulb().geometry(), until: 140 }], lamplit(16), { cast: false })
		];
		this.lines = new Mesh(cable.geometry(), metal);
		this.halo = halos(asThings());
		const on = () => this.object.visible && this.object.parent !== null;
		this.leave = kit.pass(dimmed(new LampLight(asThings(hidden()), on)));
		for (const lot of this.lots) this.object.add(...lot.meshes);
		this.object.add(this.lines, this.halo);
	}

	update(frame: Frame): void {
		for (const lot of this.lots) lot.update(frame);
		this.halo.visible = frame.air.night > 0.02;
	}

	dispose(): void {
		this.leave();
		for (const lot of this.lots) lot.dispose();
		off(this.lines, this.halo);
	}
}
