// A car as numbers alone: curves over bonnet, glass and roof, the width from above, and a face of
// lamps, grille and plates. The five bodies of the street are five rows; a sixth is one more.
import type { Body, Curve } from '../../engine/traffic/models/body';
import { BODY, type CarKind, FACE } from '../../engine/traffic/models/bodies';
import type { Face } from '../../engine/traffic/models/bodies';
import { car } from '../../engine/traffic/models/cars';
import { LAMP } from '../../engine/traffic/look/material';
import { BUS_LINES } from '../../engine/traffic/look/paper';
import { paintFor, seatOf } from '../../engine/traffic/drive';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask, lend, listOf, YES_NO, yes } from './alone';
import { standing } from './wheels';

type Words = { clad: string; hatch: string };
export type Car = {
	body: Omit<Body, keyof Words | 'blind' | 'brow'> & Words & { blind: number; brow: number };
	face: Omit<Face, 'grille' | 'rail' | 'strip'> & {
		grille: Curve[number] | number[];
		rail: string;
		strip: number[];
	};
};

const rowOf = (kind: CarKind): Car => {
	const { clad, hatch, blind = 0, brow = 0, ...body } = BODY[kind];
	const { grille = [0, 0, 0], rail, strip = [0, 0], ...face } = FACE[kind];
	return {
		body: { ...body, clad: yes(clad), hatch: yes(hatch), blind, brow },
		face: { ...face, grille: [...grille], rail: yes(rail), strip: [...strip] }
	};
};
/** Zeros stand for what a car has not, because a menu needs a slider for everything. */
const bodyOf = ({ body: { clad, hatch, blind, brow, ...body } }: Car): Body => ({
	...body,
	...(clad === 'yes' && { clad: true }),
	...(hatch === 'yes' && { hatch: true }),
	...(blind && { blind }),
	...(brow && { brow })
});
const faceOf = ({ face: { grille, rail, strip, ...face } }: Car): Face => ({
	...face,
	...(grille[0] && { grille: grille as [number, number, number] }),
	...(rail === 'yes' && { rail: true }),
	...(strip[1] && { strip: strip as [number, number] })
});

const pair = (low: number, high: number) => listOf([low, high], 2);
const line = (high: number): Limits => listOf(listOf([-1, high], 2), 2, 20);
const patch: Limits = listOf(pair(0, 3), 4);
const limits: Limits = {
	body: {
		length: [2.4, 8],
		width: [1.3, 2.6],
		wheel: [0.22, 0.6],
		axles: pair(0.3, 7),
		top: line(8),
		belt: line(8),
		plan: line(8),
		screen: pair(0, 8),
		back: pair(0, 8),
		windows: pair(0, 8),
		posts: listOf(pair(0, 8), 0, 8),
		lean: [0, 1],
		nose: listOf(pair(0, 4), 10),
		tail: listOf(pair(0, 4), 10),
		round: pair(1.5, 12),
		sill: [0.08, 0.6],
		clad: YES_NO,
		hatch: YES_NO,
		blind: [0, 8],
		brow: [0, 9]
	},
	face: {
		lamp: patch,
		tail: patch,
		grille: listOf([0, 2], 3),
		intake: listOf([0, 2], 3),
		plates: pair(0, 2),
		doors: listOf([0, 8], 0, 6),
		spokes: [3, 20],
		mirror: [0.4, 2.5],
		rail: YES_NO,
		strip: pair(0, 2)
	}
};
const rising = (points: readonly (readonly number[])[]) =>
	points.every(([u], i) => !i || u! > points[i - 1]![0]!);

export const cars: Family<Car> = {
	name: 'traffic.car',
	version: 1,
	about: {
		family: 'cars',
		grown: 'all',
		from: 'curves of roof, belt line, width, nose and tail, axles, windows, doors, lamps (engine/traffic/models/bodies.ts); paint, plate and taxi sign from the seed',
		lacks:
			'the interior is drawn by the shader; plates and boards are written with the browser’s own typeface'
	},
	says: 'In: metres behind the front bumper and heights over the road; nose and tail run in ten points from the roof down. Out: a body in five degrees of detail, which joins the one batch of all vehicles. 0 means the car has no such part.',
	own: Object.fromEntries((Object.keys(BODY) as CarKind[]).map((kind) => [kind, rowOf(kind)])),
	limits,
	wrong: ({ body }) => [
		...(['top', 'belt', 'plan'] as const)
			.filter((name) => !rising(body[name]))
			.map((name) => `body.${name} does not run from the front to the rear`),
		...(body.axles[0] < body.axles[1] && body.axles[1] < body.length
			? []
			: ['the axles are not in order, or behind the car'])
	],
	most: { calls: 1, triangles: 16_000, mb: 2 },
	cost: (thing, key) => ask(cars.show!(thing, 1, key)),
	show(thing, seed, key) {
		const kind = key as CarKind;
		const { hex, taxi } = paintFor(kind, seed);
		return lend(BODY, kind, bodyOf(thing), () =>
			lend(FACE, kind, faceOf(thing), () =>
				standing(
					[
						{
							shape: car(kind, 0).build(38),
							colour: hex,
							always: taxi ? LAMP.taxi : 0,
							board: seed % BUS_LINES.length,
							seat: seatOf(kind)
						}
					],
					seed
				)
			)
		);
	}
};
