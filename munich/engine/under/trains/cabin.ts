// The inside of a carriage: lining, lamps, seats, poles, straps, the plan over the doors and the
// screens that say where it goes.
import type { Form, P3, Stuff } from '../form';
import { wideAt, zones } from './body';
import type { Make } from './makes';
import { seat } from './seat';

const LAMP: Stuff = { colour: [1, 0.97, 0.9], rough: 0.4, glow: 1, inside: 1 };
const SEAM: Stuff = { colour: [0.05, 0.05, 0.052], rough: 0.7, inside: 1 };
const PLAN: Stuff = { colour: [0.8, 0.8, 0.77], rough: 0.4, inside: 1, glow: 6 };
const GREY: Stuff = { colour: [0.2, 0.205, 0.215], rough: 0.55, inside: 1 };
const LEATHER: Stuff = { colour: [0.03, 0.03, 0.033], rough: 0.5, inside: 1 };
const SCREEN: Stuff = { colour: [0.01, 0.01, 0.01], rough: 0.15, glow: 4 };
const HALF = 1.34;

/** What passengers sit and stand between. */
export function room(m: Make, body: Form): void {
	const back = -m.long / 2;
	const front = m.long / 2 - m.cab;
	ground(m, body, back, front);
	ceiling(m, body, back, front);
	lining(m, body, front);
	if (m.cab)
		body
			.of(m.inner)
			.quad(
				[-HALF, m.floor, front],
				[HALF, m.floor, front],
				[HALF, m.ceiling, front],
				[-HALF, m.ceiling, front]
			);
	seats(m, body, front);
	atDoors(m, body, front);
}

function ground(m: Make, body: Form, back: number, front: number): void {
	const flat = (x0: number, x1: number, y: number, z0: number, z1: number) =>
		body.quad([x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1]);
	body.of(m.ground);
	flat(-HALF, HALF, m.floor, back, front);
	// A yellow line one feels under the sole before every door.
	for (const d of m.doors)
		for (const s of [-1, 1]) {
			const [a, b] = [s * 1.16, s * 1.22].sort((p, q) => p - q) as [number, number];
			body.of({ colour: [0.62, 0.42, 0.03], rough: 0.7, inside: 1 });
			flat(a, b, m.floor + 0.003, d - m.wide / 2, d + m.wide / 2);
		}
}

/** A flat middle with a slot for the air, a band of light on both sides, and rails to hold on to. */
function ceiling(m: Make, body: Form, back: number, front: number): void {
	const top = m.ceiling;
	const down = (x0: number, y0: number, x1: number, y1: number) =>
		body.quad([x0, y0, back], [x1, y1, back], [x1, y1, front], [x0, y0, front]);
	body.of(m.inner);
	down(-0.62, top, -0.2, top);
	down(0.2, top, 0.62, top);
	down(-0.17, top - 0.012, 0.17, top - 0.012);
	body.of(SEAM);
	down(-0.2, top + 0.004, -0.17, top + 0.004);
	down(0.17, top + 0.004, 0.2, top + 0.004);
	for (const s of [-1, 1]) {
		const slope = (x0: number, y0: number, x1: number, y1: number) =>
			s > 0 ? down(x0, y0, x1, y1) : down(-x1, y1, -x0, y0);
		body.of(m.inner);
		slope(0.76, top, 1.24, top - 0.24);
		body.of(LAMP);
		slope(0.62, top + 0.01, 0.76, top);
		const rail = m.pole;
		const y = top - 0.24;
		body.of(rail).bar(
			[
				[s * 0.6, y, back + 0.4],
				[s * 0.6, y, front - 0.3]
			],
			0.017
		);
		for (let z = back + 0.9; z < front - 0.4; z += 2.3) {
			body.of(rail).bar(
				[
					[s * 0.6, y, z],
					[s * 0.6, top, z]
				],
				0.011,
				4
			);
			for (const off of [0.45, 0.85, 1.25])
				if (z + off < front - 0.4) strap(body, s * 0.6, y, z + off);
		}
	}
}

/** A loop of leather with a grip at its end. */
function strap(body: Form, x: number, y: number, z: number): void {
	body.of(LEATHER).box([x - 0.014, y - 0.19, z - 0.003], [x + 0.014, y + 0.02, z + 0.003]);
	const ring = [0, 1, 2, 3, 4, 5, 6].map((i): P3 => {
		const t = (i / 6) * Math.PI * 2;
		return [x + Math.sin(t) * 0.052, y - 0.24 + Math.cos(t) * 0.052, z];
	});
	body.bar(ring, 0.009, 4);
}

/** Walls around the panes, a dark skirting where shoes and bags rub. */
function lining(m: Make, body: Form, front: number): void {
	const [low, high] = m.glass;
	for (const { from, to, kind } of zones(m)) {
		if (from >= front) continue;
		const band = (y0: number, y1: number, stuff: Stuff, off = 0.09) => {
			for (const s of [-1, 1]) {
				const x = (y: number) => s * (wideAt(m.profile, y) - off);
				const [a, b] = s > 0 ? [from, to] : [to, from];
				body.of(stuff).quad([x(y0), y0, a], [x(y0), y0, b], [x(y1), y1, b], [x(y1), y1, a]);
			}
		};
		band(m.floor + 0.24, low, m.inner);
		band(m.floor, m.floor + 0.24, GREY, 0.1);
		band(high, m.ceiling - 0.2, m.inner);
		if (kind === 'wall') band(low, high, m.inner);
	}
}

/** Two by two they face each other under every pane, a pole at the corner of every second pair. */
function seats(m: Make, body: Form, front: number): void {
	const shell = seat(0.45, m.seat, GREY);
	for (const { from, to, kind } of zones(m)) {
		if (kind !== 'window' || to > front || to - from < 1.1) continue;
		const middle = (from + to) / 2;
		const reach = Math.min((to - from) / 2 + 0.1, 1.02);
		for (const s of [-1, 1])
			for (const dir of [-1, 1]) {
				const z = middle + dir * reach;
				for (const x of [0.36, 0.83]) {
					const x0 = s > 0 ? x : -x - 0.45;
					// Turned round where it looks back; a turn keeps left and right in place here.
					if (dir > 0)
						body.add(
							shell,
							([a, b, c]) => [x0 + 0.45 - a, m.floor + b, z - c],
							([a, b, c]) => [-a, b, -c]
						);
					else body.add(shell, ([a, b, c]) => [x0 + a, m.floor + b, z + c]);
				}
				const y = m.floor;
				const hand = z + dir * 0.05;
				body.of(m.pole);
				if (dir > 0) {
					body.bar(
						[
							[s * 0.345, y + 0.42, hand],
							[s * 0.345, m.ceiling, hand]
						],
						0.017
					);
				} else
					body.bar(
						[
							[s * 0.36, y + 0.86, hand],
							[s * 0.325, y + 0.98, hand],
							[s * 0.325, y + 1.16, hand],
							[s * 0.42, y + 1.2, hand]
						],
						0.014
					);
			}
	}
}

/** Poles and glass beside each door, the plan of the line over it, a screen across the aisle. */
function atDoors(m: Make, body: Form, front: number): void {
	for (const d of m.doors) {
		for (const s of [-1, 1]) {
			for (const e of [-1, 1]) {
				const z = d + e * (m.wide / 2 + 0.12);
				if (z > front) continue;
				body.of(m.pole).bar(
					[
						[s * 0.98, m.floor, z],
						[s * 0.94, m.ceiling - 0.05, z]
					],
					0.018
				);
			}
			plan(m, body, d, s);
		}
		// Told to both ends of the car.
		if (d > front - 0.5) continue;
		const [y0, y1] = [m.ceiling - 0.2, m.ceiling - 0.075];
		body.of(GREY).box([-0.52, y0 - 0.02, d - 0.03], [0.52, y1 + 0.02, d + 0.03]);
		body.of(SCREEN);
		const uv: [number, number][] = [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		];
		const at = (x: number, y: number, z: number): P3 => [x, y, z];
		const f = d + 0.032;
		body.quad(at(-0.5, y0, f), at(0.5, y0, f), at(0.5, y1, f), at(-0.5, y1, f), uv);
		const b = d - 0.032;
		body.quad(at(0.5, y0, b), at(-0.5, y0, b), at(-0.5, y1, b), at(0.5, y1, b), uv);
	}
}

/** The line with its stops as a printed strip on the slope over a door. */
function plan(m: Make, body: Form, door: number, s: number): void {
	const top = m.ceiling;
	/** A place on that slope: metres along the car, share of its height, and off it. */
	const at = (z: number, up: number, off: number): P3 => [
		s * (1.24 - 0.48 * up - off * 0.45),
		top - 0.24 + 0.24 * up - off * 0.9,
		z
	];
	const flat = (z0: number, z1: number, u0: number, u1: number, off: number) => {
		const [a, b] = s > 0 ? [z0, z1] : [z1, z0];
		const uv: [number, number][] = [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		];
		body.quad(at(a, u0, off), at(b, u0, off), at(b, u1, off), at(a, u1, off), uv);
	};
	// What is printed on it depends on the train's line: sheet.ts draws the plan of each.
	body.of(PLAN);
	flat(door - 0.68, door + 0.68, 0.1, 0.8, 0.004);
}
