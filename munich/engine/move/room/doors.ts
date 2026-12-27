// The doors of a tram or a bus from inside: two leaves of glass that swing out and slide apart, the
// post they run in, a screen of glass against the draught, poles to hold, and what hangs on them.
import type { P3 } from '../../under/form';
import type { Door } from '../ride';
import { SILL, sheet, TOP } from './shell';
import { stop } from './seats';
import { type Plan, pierced, S, tube } from './stuff';

/** What of the sheet of writing is what: left, foot, right, top, in shares of it. */
export const PARTS = {
	screen: [0, 0.38, 1, 1],
	route: [0, 0.1, 1, 0.36],
	note: [0, 0, 0.12, 0.09],
	seal: [0.13, 0, 0.25, 0.09],
	fares: [0.26, 0, 0.5, 0.09]
} as const;
/** The poles by a door stand here, and guest/kinds knows it: metres from the wall and the door. */
const POLE = { in: 0.42, off: 0.2 } as const;
/** Metres out from the side and past the door to which its light is followed. */
const SHINES = { out: 3, beside: 1.6 } as const;

export function doors(p: Plan): void {
	for (const d of p.cabin.doors) {
		leaves(p, d);
		portal(p, d);
		plan(p, d);
		shine(p, d);
		for (const end of [-1, 1] as const) {
			const z = d.at[2] + end * (d.wide / 2 + POLE.off);
			if (z > p.front - 0.12 || z < p.back + (p.cabin.floor.bench ?? 0.12)) continue;
			guard(p, d, z, end);
		}
	}
}

/** Two leaves; `leaf` tells the shader which one it is, so that it moves by itself. */
function leaves(p: Plan, { at, wide, side }: Door): void {
	const { body: f, glass: g, up, wall } = p;
	const [low, high] = [up + 0.02, up + TOP + 0.03];
	const [inside, outside] = [wall - 0.012, wall + 0.03];
	for (const leaf of [-1, 1] as const) {
		const [z0, z1] = [at[2] + (leaf < 0 ? -wide / 2 + 0.012 : 0.006), 0].map((v, i) =>
			i ? at[2] + (leaf < 0 ? -0.006 : wide / 2 - 0.012) : v
		) as [number, number];
		const rim = [z0, low, z1, high] as const;
		const inset = [0.055, 0.13, 0.055, 0.09] as const;
		pierced(f, (z, y, out): P3 => [side * (inside + out), y, z], rim, inset, {
			...{ r: 0.05, deep: 0.02, wall: S.dark, leaf }
		});
		pierced(f, (z, y, out): P3 => [side * (outside - out), y, z], rim, inset, {
			...{ r: 0.05, deep: 0.02, wall: S.outerDark, leaf }
		});
		// Its lower part is blue outside, as the side of the car is.
		const blue = (z: number, y: number): P3 => [side * (outside + 0.002), y, z];
		f.of(S.outerBlue, leaf).quad(
			...([blue(z0, low), blue(z1, low), blue(z1, low + 0.125), blue(z0, low + 0.125)] as const)
		);
		// Rubber where the two meet and all around.
		const lip = leaf < 0 ? z1 : z0;
		f.of(S.rubber, leaf).box(
			[side * (inside - 0.006), low, lip - 0.012],
			[side * (outside + 0.004), high, lip + 0.012]
		);
		const x = side * (wall + 0.009);
		g.of(S.clear, leaf).quad(
			[x, low + 0.12, z0 + 0.05],
			[x, low + 0.12, z1 - 0.05],
			[x, high - 0.085, z1 - 0.05],
			[x, high - 0.085, z0 + 0.05]
		);
		// A grip along the leaf for whoever gets on.
		const hand = leaf < 0 ? z0 + 0.075 : z1 - 0.075;
		const grip = side * (inside - 0.045);
		f.of(S.pole, leaf);
		tube(
			f,
			[
				[side * inside, up + 0.72, hand],
				[grip, up + 0.77, hand],
				[grip, up + 1.33, hand],
				[side * inside, up + 1.38, hand]
			],
			0.013,
			8
		);
	}
}

/** A sheet on the pavement before the door; look.ts lays it down and lights it. */
function shine({ glass: g, cabin }: Plan, { at, wide, side }: Door): void {
	const [x0, x1] = [side * (cabin.width / 2 + 0.04), side * (cabin.width / 2 + SHINES.out)];
	const half = wide / 2 + SHINES.beside;
	g.of(S.shine).quad(
		[x0, 0, at[2] - half],
		[x0, 0, at[2] + half],
		[x1, 0, at[2] + half],
		[x1, 0, at[2] - half]
	);
}

/** The frame around the opening, the drive over it, and the button that opens it. */
function portal(p: Plan, { at, wide, side }: Door): void {
	const { body: f, up, wall } = p;
	const x = (out: number) => side * (wall + out);
	f.of(S.dark);
	for (const end of [-1, 1]) {
		const z = at[2] + (end * wide) / 2;
		f.box([x(-0.03), up, z - 0.022], [x(0.05), up + TOP + 0.06, z + 0.022]);
		// The button with its green ring, on the post at the height of a hand.
		const [y, to] = [up + 1.12, z + end * 0.045];
		f.of(S.box).box([x(-0.052), y - 0.07, to - 0.035], [x(0.01), y + 0.07, to + 0.035]);
		const round = (r: number, out: number, stuff: typeof S.green | typeof S.steel) => {
			f.of(stuff);
			for (let i = 0; i < 14; i++) {
				const [a, b] = [i, i + 1].map((k): P3 => {
					const t = (k / 14) * Math.PI * 2;
					return [x(out), y + Math.cos(t) * r, to + Math.sin(t) * r];
				}) as [P3, P3];
				f.tri([x(out - 0.004), y, to], a, b);
			}
		};
		round(0.026, -0.053, S.green);
		round(0.018, -0.058, S.steel);
		f.of(S.dark);
	}
	f.box(
		[x(-0.035), up + TOP + 0.03, at[2] - wide / 2],
		[x(0.05), up + TOP + 0.075, at[2] + wide / 2]
	);
	// A lamp over the step.
	f.of(S.lamp).box(
		[x(-0.034), up + TOP + 0.024, at[2] - 0.16],
		[x(-0.012), up + TOP + 0.031, at[2] + 0.16]
	);
}

/** The line with all its stops on the slope over the door, under a thin frame. */
function plan({ body: f, up, top, wall }: Plan, { at, side }: Door): void {
	const [y0, y1] = [up + TOP + 0.085, Math.min(top - 0.045, up + TOP + 0.29)];
	const [x0, x1] = [wall - 0.05, wall - 0.05 - (y1 - y0) * 0.75];
	const half = Math.min((y1 - y0) * 3.6, 0.62);
	const [a, b] = side > 0 ? [half, -half] : [-half, half];
	f.of(S.shell).quad(
		[side * (x0 + 0.004), y0 - 0.008, at[2] - half - 0.01],
		[side * (x0 + 0.004), y0 - 0.008, at[2] + half + 0.01],
		[side * (x1 + 0.004), y1 + 0.008, at[2] + half + 0.01],
		[side * (x1 + 0.004), y1 + 0.008, at[2] - half - 0.01]
	);
	sheet(
		f,
		[side * x0, y0, at[2] - a],
		[side * x0, y0, at[2] - b],
		[side * (x1 - x0), y1 - y0, 0],
		S.paper,
		PARTS.route
	);
}

/** A pole from floor to ceiling, and between it and the wall a pane that keeps the wind off. */
function guard(p: Plan, { side }: Door, z: number, end: 1 | -1): void {
	const { body: f, glass: g, up, top, wall, cabin } = p;
	const x = side * (cabin.floor.half - POLE.in);
	f.of(S.pole);
	tube(
		f,
		[
			[x, up, z],
			[x, top - 0.01, z]
		],
		0.017
	);
	const [near, far] = [x + side * 0.03, side * (wall - 0.06)];
	const [y0, y1, y2] = [up + 0.16, up + 0.66, up + SILL + 0.86];
	f.of(S.box).box([near, y0, z - 0.012], [far, y1, z + 0.012]);
	f.of(S.pole);
	tube(
		f,
		[
			[x, y2, z],
			[far - side * 0.07, y2, z],
			[far, y2 - 0.07, z],
			[far, y0 + 0.1, z]
		],
		0.011,
		8
	);
	for (const y of [y1 - 0.02, y0 + 0.02])
		f.of(S.grip).box(
			[x - side * 0.02, y - 0.02, z - 0.02],
			[near + side * 0.02, y + 0.02, z + 0.02]
		);
	g.of(S.clear).quad([near, y1, z], [far, y1, z], [far, y2, z], [near, y2, z]);
	// On both faces of the pane, each to be read from its own side: whoever looks ahead has the
	// car's left on the left, whoever looks back has it on the right.
	const [low, high] = [near + side * 0.1, near + side * 0.22].sort((a, b) => a - b);
	for (const e of [1, -1]) {
		const [a, b] = e > 0 ? [low!, high!] : [high!, low!];
		const at = (x: number): P3 => [x, y1 + 0.5, z + e * 0.004];
		sheet(f, at(a), at(b), [0, 0.09, 0], S.paper, PARTS.note);
	}
	stop(p, x, up + 1.2, z, -side);
	if (end > 0) stamp(p, x, up + 0.86, z);
}

/** The box that prints time and place on a ticket. */
function stamp({ body: f }: Plan, x: number, y: number, z: number): void {
	f.of(S.machine).box([x - 0.055, y, z + 0.018], [x + 0.055, y + 0.21, z + 0.12]);
	f.of(S.slot).box([x - 0.036, y + 0.145, z + 0.119], [x + 0.036, y + 0.153, z + 0.1215]);
	f.of(S.pole).box([x - 0.044, y + 0.128, z + 0.119], [x + 0.044, y + 0.17, z + 0.1207]);
	f.of(S.green).box([x - 0.004, y + 0.182, z + 0.119], [x + 0.004, y + 0.19, z + 0.1225]);
	f.of(S.box).box([x - 0.022, y + 0.05, z - 0.02], [x + 0.022, y + 0.14, z + 0.02]);
}
