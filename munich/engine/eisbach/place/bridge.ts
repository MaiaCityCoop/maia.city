// The bridge under the Prinzregentenstrasse, seen from the water: a flat arch the stream shoots out
// of, a small one beside it, a cornice, and the parapet with its piers that people lean on all day.
// Place and width are the map's; heights and members are read from the photograph of 2022.
import type { HeightAt } from '../../../city/height';
import { BRIDGE, ZERO } from '../plan';
import { SLAB } from '../seam';
import { clamp, mix, type V3 } from './dice';
import { type Paint, type Put, type Solid, stand } from './solid';

const [WX, WZ] = BRIDGE.west;
const LONG = Math.hypot(BRIDGE.east[0] - WX, BRIDGE.east[1] - WZ);
const [DX, DZ] = [(BRIDGE.east[0] - WX) / LONG, (BRIDGE.east[1] - WZ) / LONG];
/** From metres along the bridge (from the west), over the stream, and out over the water. */
export const onBridge = (s: number, up: number, out: number): V3 => [
	WX + DX * s + DZ * out,
	ZERO + up,
	WZ + DZ * s - DX * out
];
const along = (x: number) => (x - WX) / DX;

const STONE: Paint = { stuff: 'stone', tint: 0x93846c };
const DARK: Paint = { stuff: 'stone', tint: 0x7d705a };
const CAP: Paint = { stuff: 'stone', tint: 0x9d9079 };

type Arch = { from: number; to: number; crown: number; spring: number };
const MOUTH: Arch = {
	...{ from: along(BRIDGE.mouth[0]), to: along(BRIDGE.mouth[1]) },
	...{ crown: BRIDGE.crown, spring: 0.1 }
};
const SIDE: Arch = {
	...{ from: along(BRIDGE.side.from), to: along(BRIDGE.side.to) },
	...{ crown: BRIDGE.side.crown + 0.25, spring: 0.15 }
};
const FOOT = -1.4;

/** The arch's underside at a place along the bridge, or its foot where the wall stands. */
function under(a: Arch, s: number): number {
	const t = (2 * s - a.from - a.to) / (a.to - a.from);
	return Math.abs(t) >= 1 ? FOOT : a.spring + (a.crown - a.spring) * Math.sqrt(1 - t * t);
}
/** Places along an arch, close together where it stands steep. */
const places = (a: Arch, n: number) =>
	Array.from({ length: n + 1 }, (_, i) =>
		mix(a.from, a.to, 0.5 - 0.5 * Math.cos((i / n) * Math.PI))
	);

function wallOver(c: Solid, s0: number, s1: number, low0: number, low1: number, top: number): void {
	const rows = 4;
	for (let r = 0; r < rows; r++) {
		const y = (low: number, k: number) => mix(low, top, k / rows);
		c.quad(
			onBridge(s1, y(low1, r), 0),
			onBridge(s0, y(low0, r), 0),
			onBridge(s0, y(low0, r + 1), 0),
			onBridge(s1, y(low1, r + 1), 0),
			STONE,
			[-s1, mix(low1, top, r / rows)]
		);
	}
}

/** The ring of cut stones around an arch, and the vault going into the dark behind it. */
function arch(c: Solid, a: Arch, n: number, deep: number): void {
	const line = places(a, n).map((s) => [s, under(a, s) === FOOT ? a.spring : under(a, s)] as const);
	const [wide, out] = [0.34, 0.09];
	const middle = (a.from + a.to) / 2;
	const outer = line.map(([s, y]): readonly [number, number] => {
		const [dx, dy] = [(s - middle) / ((a.to - a.from) / 2), (y - a.spring) / (a.crown - a.spring)];
		const l = Math.hypot(dx * 0.4, dy) || 1;
		return [s + (wide * dx * 0.4) / l, y + (wide * dy) / l];
	});
	for (let i = 1; i < line.length; i++) {
		const [p, q, r, t] = [line[i - 1]!, line[i]!, outer[i]!, outer[i - 1]!];
		c.quad(
			onBridge(...q, out),
			onBridge(...p, out),
			onBridge(...t, out),
			onBridge(...r, out),
			CAP,
			[i * 0.4, 0]
		);
		c.quad(onBridge(...r, out), onBridge(...t, out), onBridge(...t, 0), onBridge(...r, 0), DARK);
		// The vault: light dies within a few metres.
		for (let k = 0; k < 4; k++) {
			const [near, far] = [mix(out, -deep, (k / 4) ** 1.7), mix(out, -deep, ((k + 1) / 4) ** 1.7)];
			const paint = { ...DARK, wet: 0.6, light: 0.4 * 0.45 ** k };
			c.quad(
				onBridge(...p, near),
				onBridge(...q, near),
				onBridge(...q, far),
				onBridge(...p, far),
				paint,
				[i, k]
			);
		}
	}
	const black: Paint = { stuff: 'plain', tint: 0x050504, light: 0 };
	c.quad(
		onBridge(a.to, FOOT, -deep),
		onBridge(a.from, FOOT, -deep),
		onBridge(a.from, a.crown, -deep),
		onBridge(a.to, a.crown, -deep),
		black
	);
	for (const s of [a.from, a.to])
		for (const [p, q] of [
			[out, -deep],
			[-deep, out]
		] as const)
			c.quad(
				onBridge(s, FOOT, p),
				onBridge(s, FOOT, q),
				onBridge(s, a.spring, q),
				onBridge(s, a.spring, p),
				{ ...DARK, wet: 1, light: 0.12 }
			);
}

/** A straight member along the bridge by its outline [out, up], from the lowest edge outwards. */
function member(c: Solid, s0: number, s1: number, outline: [number, number][], paint: Paint): void {
	const n = Math.max(Math.round((s1 - s0) / 0.9), 1);
	const path = Array.from({ length: n + 1 }, (_, i) => onBridge(mix(s1, s0, i / n), 0, 0));
	// Walking west the open side lies to the right.
	c.sweep(outline, path, paint, 0.008);
}

/** Gives a frame on the bridge's face: x along it, y up, z out over the water. */
const facing =
	(s: number, up: number, out: number): Put =>
	([x, y, z]) =>
		onBridge(s - x, up + y, out + z);

/** The pier between the arches, carried on up through the parapet to a cap like a small roof. */
function pier(c: Solid, s: number, wide: number): void {
	const top = BRIDGE.top + 0.05;
	c.box(facing(s, FOOT, 0.02), [wide, BRIDGE.band - FOOT, 0.36], STONE, 0.03);
	c.box(facing(s, BRIDGE.band + 0.28, -0.2), [wide, top - BRIDGE.band - 0.28, 0.78], STONE, 0.025);
	c.box(facing(s, BRIDGE.band + 0.56, 0.2), [wide * 0.62, 0.72, 0.06], DARK, 0.02);
	c.box(facing(s, top, -0.2), [wide + 0.24, 0.14, 1.02], CAP, 0.03);
	const [w, d, y, h] = [(wide + 0.24) / 2, 0.5, top + 0.14, 0.52];
	const at = facing(s, y, -0.2);
	c.quad(at([-w, 0, d]), at([0, h, d]), at([0, h, -d]), at([-w, 0, -d]), CAP);
	c.quad(at([0, h, d]), at([w, 0, d]), at([w, 0, -d]), at([0, h, -d]), CAP);
	c.quad(at([-w, 0, d]), at([w, 0, d]), at([0, h, d]), at([0, h, d]), DARK);
	c.quad(at([w, 0, -d]), at([-w, 0, -d]), at([0, h, -d]), at([0, h, -d]), DARK);
}

/** A round stone set in the parapet, a carved head in it, worn beyond knowing. */
function medallion(c: Solid, s: number): void {
	const at = onBridge(s, 3.68, 0);
	const put: Put = ([x, y, z]) => [at[0] + DX * x + DZ * y, at[1] + z, at[2] + DZ * x - DX * y];
	c.turned(
		put,
		[
			[0.4, 0],
			[0.4, 0.05],
			[0.35, 0.08],
			[0.29, 0.06],
			[0.27, -0.01],
			[0.16, 0.02],
			[0.13, 0.09],
			[0, 0.12]
		],
		DARK,
		20
	);
}

function parapet(c: Solid): void {
	const [low, top] = [BRIDGE.band, BRIDGE.top];
	const outline: [number, number][] = [
		[0, low - 0.32],
		[0.1, low - 0.24],
		[0.13, low - 0.1],
		[0.3, low],
		[0.32, low + 0.16],
		[0.27, low + 0.22],
		[0.03, low + 0.28],
		[0.02, top - 0.28],
		[0.1, top - 0.24],
		[0.14, top - 0.16],
		[0.13, top - 0.07],
		[-0.14, top],
		[-0.42, top - 0.07],
		[-0.44, top - 0.2],
		[-0.38, top - 0.25],
		[-0.38, BRIDGE.footway - 0.1]
	];
	member(c, 0, LONG, outline, STONE);
	pier(c, along(904.85), 1.5);
	pier(c, along(917.4), 1.5);
	for (const x of [906.9, 910.9, 914.9]) medallion(c, along(x));
	const [bx, bz, bh] = BRIDGE.ball;
	const post = stand([bx, 0, bz], Math.atan2(DZ, DX));
	c.box((p) => post([p[0], ZERO + 2.6 + p[1], p[2]]), [0.62, 1.95, 0.62], STONE, 0.03);
	c.turned(
		(p) => [bx + p[0], ZERO + bh - 0.56 + p[1], bz + p[2]],
		[
			[0.36, 0],
			[0.36, 0.09],
			[0.2, 0.16],
			[0.16, 0.24],
			[0.24, 0.31],
			[0.31, 0.42],
			[0.33, 0.56],
			[0.31, 0.7],
			[0.23, 0.82],
			[0.1, 0.88],
			[0, 0.89]
		],
		CAP,
		14
	);
}

/** `lid` are the heights of the city's land over the vault (lidOf), where one stands around it: that
 * brings its own pavement and street. */
export function bridge(c: Solid, lid: readonly number[] | null = null): void {
	const edges = [0, ...places(SIDE, 14), ...places(MOUTH, 30), LONG];
	const low = (s: number) => Math.max(under(SIDE, s), under(MOUTH, s));
	for (let i = 1; i < edges.length; i++) {
		const [a, b] = [edges[i - 1]!, edges[i]!];
		if (b - a < 1e-6) continue;
		const inside = (s: number) =>
			(s > SIDE.from && s < SIDE.to) || (s > MOUTH.from && s < MOUTH.to);
		const open = inside((a + b) / 2);
		const [la, lb] = open ? [Math.max(low(a), 0.12), Math.max(low(b), 0.12)] : [FOOT, FOOT];
		wallOver(c, a, b, la, lb, BRIDGE.band - 0.3);
	}
	arch(c, SIDE, 14, 4);
	arch(c, MOUTH, 30, 13);
	parapet(c);
	if (lid) cover(c, lid);
	else footway(c);
	shelf(c);
}

/** The pavement behind the parapet, the kerb and the street. */
function footway(c: Solid): void {
	const flat = (s0: number, s1: number, out0: number, out1: number, up: number, tint: number) => {
		const n = 9;
		for (let i = 0; i < n; i++) {
			const [a, b] = [mix(s0, s1, i / n), mix(s0, s1, (i + 1) / n)];
			c.quad(
				onBridge(a, up, out1),
				onBridge(b, up, out1),
				onBridge(b, up, out0),
				onBridge(a, up, out0),
				{ stuff: 'kerb', tint },
				[a, out1]
			);
		}
	};
	flat(0, LONG, -0.38, -5.2, BRIDGE.footway, 0x6d6a63);
	flat(0, LONG, -5.2, -20, BRIDGE.footway - 0.12, 0x4c4b49);
	member(
		c,
		0,
		LONG,
		[
			[-5.2, BRIDGE.footway - 0.12],
			[-5.2, BRIDGE.footway + 0.01],
			[-5.02, BRIDGE.footway + 0.01]
		],
		{ stuff: 'kerb', tint: 0x8b877c }
	);
}

const [LID_LONG, LID_DEEP] = [10, 5];
function overVault(i: number, k: number): V3 {
	const [from, to, deep] = [SLAB.from - 0.2, SLAB.to + 0.2, SLAB.deep + 0.2];
	return onBridge(mix(from, to, i / LID_LONG), 0, -mix(0.3, deep, k / LID_DEEP));
}
/** The city's heights where the slab over the vault lies, row by row. */
export const lidOf = (land: HeightAt): number[] =>
	Array.from({ length: (LID_LONG + 1) * (LID_DEEP + 1) }, (_, n) => {
		const [x, , z] = overVault(n % (LID_LONG + 1), Math.floor(n / (LID_LONG + 1)));
		return land(x, z);
	});

/** In the city only the vault needs one: the map has the open stream there, as far as the street. It
 * lies on the city's land, and its edges go down into it. */
function cover(c: Solid, lid: readonly number[]): void {
	const [from, to, deep] = [SLAB.from - 0.2, SLAB.to + 0.2, SLAB.deep + 0.2];
	const [n, m] = [LID_LONG, LID_DEEP];
	const at = (i: number, k: number, down = 0): V3 => {
		const [x, , z] = overVault(i, k);
		return [x, lid[k * (n + 1) + i]! + 0.025 - down, z];
	};
	const paint: Paint = { stuff: 'paving', tint: 0x9e9b95, light: 1 };
	for (let i = 0; i < n; i++) {
		for (let k = 0; k < m; k++)
			c.quad(at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), at(i, k), paint, [
				(i * (to - from)) / n,
				(-(k + 1) * (deep - 0.3)) / m
			]);
		c.quad(at(i, m, 0.4), at(i + 1, m, 0.4), at(i + 1, m), at(i, m), paint);
	}
	for (let k = 0; k < m; k++) {
		c.quad(at(0, k, 0.4), at(0, k + 1, 0.4), at(0, k + 1), at(0, k), paint);
		c.quad(at(n, k + 1, 0.4), at(n, k, 0.4), at(n, k), at(n, k + 1), paint);
	}
}

/** Under the small arch the surfers keep a shelf: old boards, bags, a crate, a canister. */
function shelf(c: Solid): void {
	const s = clamp(along(903), SIDE.from, SIDE.to);
	const wood: Paint = { stuff: 'timber', tint: 0x4a3527, light: 0.3 };
	for (let i = 0; i < 4; i++)
		c.box(facing(s, 0.62 + 0.01 * (i % 2), 0.32 - i * 0.2), [2.1, 0.04, 0.18], wood, 0.006);
	for (const x of [-0.95, 0.95])
		for (const z of [0.3, -0.25]) c.box(facing(s + x, 0, z), [0.08, 0.62, 0.08], wood, 0.006);
	const heap: [number, number, number, V3, number][] = [
		[-0.7, 0.66, 0.1, [0.42, 0.26, 0.34], 0x1d3f2c],
		[-0.2, 0.66, 0.0, [0.36, 0.2, 0.3], 0x7a1f1c],
		[0.2, 0.66, 0.12, [0.34, 0.3, 0.26], 0x20242c],
		[0.62, 0.66, 0.02, [0.3, 0.16, 0.4], 0x8c8f8a],
		[-0.45, 0.88, 0.02, [0.5, 0.12, 0.28], 0x2b2e55]
	];
	for (const [x, up, z, size, tint] of heap)
		c.box(facing(s + x, up, z), size, { stuff: 'plain', tint, light: 0.35 }, 0.05);
}
