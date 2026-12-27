// The ground as one seamless puzzle: every square metre belongs to exactly one kind of surface.
// The pieces, the kerbs between them, the direction the paving runs in and a coarse map of what is
// near (kerbs, walls, lanes, grass) all go into one file.
import { SURFACES } from '../city/layers';
import type { Pt } from '../city/geo';
import type { Arrays } from '../city/pack';
import { type Kind, kindOf, KINDS } from '../engine/ground/kinds';
import { borders, type Edge, rampsOf, type Walk } from '../engine/ground/plan/carriage';
import {
	type Cell,
	cells,
	coarseCells,
	cutCell,
	lowArea,
	type Wall
} from '../engine/ground/plan/cells';
import { Compass, stepOf } from '../engine/ground/plan/compass';
import { fieldOf } from '../engine/ground/plan/field';
import { type Shapes, shapesOf } from '../engine/ground/plan/paving';
import { pad } from '../engine/ground/plan/shapes';
import { boxPath, combine, type Tri } from './clip';
import { inCore, type Plan } from './streets';

/** Long thin pieces: their own shape says which way they run. */
const STRIPS: Kind[] = [
	'steel',
	'groove',
	'steelflush',
	'grooveflush',
	'gutter',
	'kerb',
	'paint',
	'redlane',
	'cycle',
	'tactile'
];

/** Heights near the pavement's, in a byte. */
const centimetres = (metres: number) => Math.round(metres * 100) + 128;

class Store {
	readonly pieces: number[] = [];
	readonly kinds: number[] = [];
	readonly xz: number[] = [];
	readonly index: number[] = [];
	readonly lift: number[] = [];
	readonly turn: number[] = [];
	readonly steps: number[] = [];
	readonly stepCells: number[] = [];
	readonly stepXZ: number[] = [];
	readonly stepLift: number[] = [];
	/** Metres by metres of lawn, as triangles, for the blades near the eye. */
	readonly lawn: number[][] = [];
	stepCount = 0;

	piece(cell: Cell, kind: Kind, tri: Tri, lift: number[], turn: number[]): void {
		const { box, core, coarse } = cell;
		const scale = 65535 / (box.maxX - box.minX);
		this.pieces.push(
			SURFACES.indexOf(KINDS[kindOf(kind)]!.surface),
			// The coarse copy of the centre counts as outside, so nobody reads a place twice.
			core && !coarse ? 1 : 0,
			box.minX,
			box.minZ,
			box.maxX - box.minX,
			this.xz.length / 2,
			tri.xz.length / 2,
			this.index.length,
			tri.index.length
		);
		this.kinds.push(kindOf(kind));
		for (let i = 0; i < tri.xz.length; i += 2)
			this.xz.push(
				Math.round((tri.xz[i]! - box.minX) * scale),
				Math.round((tri.xz[i + 1]! - box.minZ) * scale)
			);
		for (const v of lift) this.lift.push(centimetres(v));
		for (const i of tri.index) this.index.push(i);
		for (const t of turn) this.turn.push(t);
		if (core && kind === 'grass')
			for (let i = 0; i < tri.index.length; i += 3)
				this.lawn.push(
					[0, 1, 2].flatMap((k) => [
						tri.xz[tri.index[i + k]! * 2]!,
						tri.xz[tri.index[i + k]! * 2 + 1]!
					])
				);
	}

	walls({ box }: Cell, walls: readonly Wall[]): void {
		if (!walls.length) return;
		const size = box.maxX - box.minX;
		const scale = 65535 / size;
		this.stepCells.push(box.minX, box.minZ, size, this.stepCount, walls.length);
		this.stepCount += walls.length;
		for (const { a, b, low, highA, highB, kind } of walls) {
			this.stepXZ.push(
				Math.round((a[0] - box.minX) * scale),
				Math.round((a[1] - box.minZ) * scale),
				Math.round((b[0] - box.minX) * scale),
				Math.round((b[1] - box.minZ) * scale)
			);
			this.stepLift.push(...[low, highA, highB].map(centimetres), kindOf(kind));
		}
	}
}

/** The way each triangle's paving runs, as a step of the compass. */
function turnsOf(kind: Kind, { xz, index }: Tri, compass: Compass | null): number[] {
	const out: number[] = [];
	if (!compass) return index.filter((_, i) => i % 3 === 0).map(() => 0);
	const strip = STRIPS.includes(kind);
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((k): Pt => {
			const v = index[i + k]!;
			return [xz[v * 2]!, xz[v * 2 + 1]!];
		}) as [Pt, Pt, Pt];
		if (!strip) {
			const middle: Pt = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
			out.push(kind === 'river' || kind === 'foam' ? compass.flow(middle) : compass.at(middle));
			continue;
		}
		const sides = [[a, b] as const, [b, c] as const, [c, a] as const];
		const [p, q] = sides.reduce((best, s) => (long(s) > long(best) ? s : best));
		out.push(stepOf(q[0] - p[0], q[1] - p[1]) % 128);
	}
	return out;
}
const long = ([a, b]: readonly [Pt, Pt]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Who crosses a kerb, the most important first: where two are close, the first one wins. */
function walksOf({ ways }: Plan, shapes: Shapes): Walk[] {
	const out: Walk[] = shapes.crossings.map(({ at, dir, way }) => {
		const reach = way.width / 2 + 2;
		const end = (s: number): Pt => [at[0] - dir[1] * s, at[1] + dir[0] * s];
		return { line: [end(-reach), end(reach)], half: 1.7, tactile: true };
	});
	const half: Record<string, number> = { cycleway: 1.4, service: 2, pedestrian: 2.6 };
	for (const kind of ['cycleway', 'service', 'pedestrian', 'footway', 'path'])
		for (const way of ways)
			if (way.kind === kind && inCore(way.line))
				out.push({ line: way.line, half: half[kind] ?? 1.3, tactile: false });
	return out;
}

/** All kerbs of the centre, cell by cell, so ramps and the field map see each one once. */
function kerbsOf(all: readonly Cell[], shapes: Shapes): Edge[] {
	return all
		.filter((c) => c.core)
		.flatMap(({ box }) => {
			const low = lowArea(box, shapes);
			return low.length ? borders(combine('and', low, [boxPath(box)]), box) : [];
		});
}

export function bakeGround(plan: Plan): { arrays: Arrays; meta: object } {
	const shapes = shapesOf(plan);
	const all = [...cells(), ...coarseCells()];
	const kerbs = kerbsOf(all, shapes);
	const ramps = rampsOf(kerbs, walksOf(plan, shapes));
	const compass = new Compass(plan.ways, plan.fronts, shapes.squares, shapes.streams);
	const store = new Store();
	const squareMetres: Partial<Record<Kind, number>> = {};
	for (const cell of all) {
		const reach = pad(cell.box, 4);
		const near = ramps.filter((r) => r.box.minX < reach.maxX && r.box.maxX > reach.minX);
		const cut = cutCell(cell, shapes, cell.core ? near : []);
		for (const { kind, tri, lift } of cut.pieces) {
			store.piece(cell, kind, tri, lift, turnsOf(kind, tri, cell.core ? compass : null));
			if (cell.coarse) continue;
			squareMetres[kind] = (squareMetres[kind] ?? 0) + areaOfTri(tri.xz, tri.index);
		}
		store.walls(cell, cut.walls);
	}
	const crossings = shapes.crossings.flatMap(({ at, dir, way, style }) => [
		Math.round(at[0] * 100),
		Math.round(at[1] * 100),
		stepOf(...dir),
		Math.round(way.width * 100),
		['plain', 'zebra', 'signals'].indexOf(style)
	]);
	return {
		meta: { cells: all.length, ramps: ramps.length, steps: store.stepCount, squareMetres },
		arrays: {
			pieces: new Int32Array(store.pieces),
			xz: new Uint16Array(store.xz),
			index: new Uint32Array(store.index),
			kinds: new Uint8Array(store.kinds),
			lift: new Uint8Array(store.lift),
			turn: new Uint8Array(store.turn),
			stepCells: new Int32Array(store.stepCells),
			stepXZ: new Uint16Array(store.stepXZ),
			stepLift: new Uint8Array(store.stepLift),
			crossings: new Int32Array(crossings),
			ramps: new Int32Array(
				ramps.flatMap((r) => [...r.at, r.half].map((v) => Math.round(v * 100)))
			),
			field: fieldOf(plan, kerbs, store.lawn)
		}
	};
}

function areaOfTri(xz: number[], index: number[]): number {
	let sum = 0;
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i]! * 2, index[i + 1]! * 2, index[i + 2]! * 2];
		sum +=
			Math.abs(
				(xz[b]! - xz[a]!) * (xz[c + 1]! - xz[a + 1]!) -
					(xz[c]! - xz[a]!) * (xz[b + 1]! - xz[a + 1]!)
			) / 2;
	}
	return sum;
}
