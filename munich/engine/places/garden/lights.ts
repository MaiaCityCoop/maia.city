// Lamps in the trees: strings of bulbs from trunk to trunk with a milky globe in the middle of
// each, and lamps on posts and under roofs where no string reaches. By day one hardly sees them; at
// dusk they make the garden.
import { Group, Mesh } from 'three';
import { type Item, Lot } from '../../lake/seehaus/lots';
import { Mould, type V3 } from '../../lake/seehaus/mould';
import { lamplit, painted } from '../../lake/seehaus/skins';
import type { Frame } from '../../part';
import type { Kit } from '../../parts';
import { halos, LampLight } from '../../people/lamplight';
import { chance } from '../../people/random';
import { PER_THING } from '../../people/thing-glsl';
import type { Things } from '../../people/things';
import { off } from '../../render/off';
import { hang, hangLamps, type LampAt, type Line, POST } from './lamps';

function ball(r: number, sides: number): Mould {
	const m = new Mould();
	const rows = Math.max(sides / 2, 4);
	return m.turned(
		[0, -r, 0],
		Array.from({ length: rows + 1 }, (_, i) => {
			const a = (i / rows) * Math.PI;
			return [Math.max(Math.sin(a) * r, 0.001), r - Math.cos(a) * r] as const;
		}),
		sides
	);
}

function* hung(lines: readonly Line[]) {
	const cable = new Mould();
	cable.tint = [0.08, 0.08, 0.08];
	const bulbs: Item[] = [];
	for (const [n, line] of lines.entries()) {
		cable.tube(
			Array.from({ length: 11 }, (_, i) => hang(line, i / 10)),
			0.008,
			3
		);
		const count = Math.floor(Math.hypot(line.a[0] - line.b[0], line.a[2] - line.b[2]) / 0.7);
		for (let i = 1; i < count; i++) {
			const [x, y, z] = hang(line, i / count);
			if (chance(n * 64 + i, 9) > 0.04) bulbs.push({ x, y: y - 0.07, z, turn: 0 });
		}
		const [x, y, z] = hang(line, 0.5);
		cable.tube([[x, y, z] as V3, [x, y - 0.4, z]], 0.008, 3);
		if (n % 8 === 7) yield;
	}
	return { cable, bulbs };
}

/** The city's light step takes a lamp's wire for its place and hangs the light this much lower. */
const WIRE = 0.7;
/** Lamps in the shape the city's light step reads. */
function asThings(lamps: readonly LampAt[]): Things {
	const list = lamps.map(({ x, y, z, on }) => ({
		...{ kind: 'hung', x, y: y + WIRE, z, heading: 0, extra: on === 'roof' ? 0.05 : 0.15 }
	}));
	const rows = new Float32Array(list.length * PER_THING * 4);
	list.forEach((l, i) => rows.set([l.x, l.y, l.z, l.heading], i * PER_THING * 4));
	return { list, rows } as unknown as Things;
}

/** A plain iron post with a cap for its globe. */
function pole(): Mould {
	const m = new Mould();
	const top = POST - 0.17;
	m.turned(
		[0, 0, 0],
		[
			[0.085, 0],
			[0.085, 0.45],
			[0.05, 0.55],
			[0.034, top - 0.12],
			[0.075, top - 0.04],
			[0.08, top],
			[0.001, top + 0.01]
		],
		8
	);
	return m;
}

/** The city's lamps stand ten metres up; these hang low over the tables and need far less. */
function dimmed(light: LampLight, lamps: readonly LampAt[]): LampLight {
	const { geometry } = (light as unknown as { mesh: Mesh }).mesh;
	const [at, how] = [geometry.getAttribute('at'), geometry.getAttribute('how')];
	lamps.forEach(({ over }, i) => {
		how.setXYZ(i, 25, how.getY(i), over);
		at.setW(i, 11.5);
	});
	return light;
}

type Lamps = { lamps: LampAt[]; lots: Lot[]; lines: Mesh };
/** Works out where they hang and moulds them, a few milliseconds at a time. */
export function* mouldLights(
	...[trunks, tables, height]: Parameters<typeof hangLamps>
): Generator<void, Lamps> {
	const { lines, lamps } = yield* hangLamps(trunks, tables, height);
	yield;
	const { cable, bulbs } = yield* hung(lines);
	yield;
	const iron = painted(0x59635d, 0.42, 0.2);
	const globes: Item[] = lamps.map(({ x, y, z }) => ({ x, y, z, turn: 0 }));
	const poles: Item[] = lamps
		.filter((l) => l.on === 'post')
		.map(({ x, y, z }) => ({ x, y: y - POST, z, turn: 0 }));
	const round = (sides: number, until: number) => ({ shape: ball(0.16, sides).geometry(), until });
	const bulb = [{ shape: ball(0.035, 6).geometry(), until: 130 }];
	const lots = [new Lot(bulbs, bulb, lamplit(16), { cast: false })];
	yield;
	lots.push(new Lot(globes, [round(20, 14), round(8, 300)], lamplit(6), { cast: false }));
	yield;
	lots.push(new Lot(poles, [{ shape: pole().geometry(), until: 300 }], iron));
	return { lamps, lots, lines: new Mesh(cable.geometry(), iron) };
}

export class Lights {
	readonly object = new Group();
	private readonly lots: Lot[];
	private readonly lines: Mesh;
	private readonly halo: Mesh;
	/** The light step costs a copy of the picture, so it joins on the first evening here. */
	private light?: LampLight;
	/** Takes the light step out of the picture again. */
	private leave?: () => void;
	private readonly things: Things;
	private readonly lamps: LampAt[];

	constructor(
		private readonly kit: Pick<Kit, 'pass'>,
		private readonly there: () => boolean,
		{ lamps, lots, lines }: Lamps
	) {
		[this.lamps, this.lots, this.lines] = [lamps, lots, lines];
		this.lines.matrixAutoUpdate = false;
		this.things = asThings(lamps);
		this.halo = halos(this.things);
		for (const lot of this.lots) this.object.add(...lot.meshes);
		this.object.add(this.lines, this.halo);
	}

	update(frame: Frame): void {
		for (const lot of this.lots) lot.update(frame);
		this.halo.visible = frame.air.night > 0.02;
		if (this.light || !this.halo.visible) return;
		this.light = dimmed(new LampLight(this.things, this.there), this.lamps);
		this.leave = this.kit.pass(this.light);
	}

	dispose(): void {
		this.leave?.();
		for (const lot of this.lots) lot.dispose();
		this.lines.geometry.dispose();
		off(this.halo);
	}
}
