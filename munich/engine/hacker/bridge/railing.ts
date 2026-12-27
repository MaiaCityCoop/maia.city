// The iron railing along both edges, and the lamps: tall posts at the piers with one arm over the
// carriageway. What people have stuck and scratched on them has no words one could read.
import type { Form, V3 } from '../kit/form';
import { at, EDGE, level, NORTH, SPAN, SPANS, street } from '../plan';
import { onRoad } from './deck';
import { isOpen } from '../platform/plan';
import { RAILED } from '../seam';
import { LIGHT, POLE, RAILING } from './paint';

export const RAIL_TOP = 1.08;
const POST = 1.8125;

/** The railing of both sides, or one third of it, for whoever builds it bit by bit. */
export function railing(f: Form, fine: boolean, third?: number): void {
	f.place = onRoad;
	const step = fine ? POST : POST * 2;
	for (const side of [-1, 1]) {
		const t = side * (EDGE - 0.04);
		let n = 0;
		for (let s: number = RAILED.from; s + step < RAILED.to; s += step) {
			if (third !== undefined && n++ % 3 !== third) continue;
			if (isOpen(s, side) || isOpen(s + step, side)) continue;
			const p = (d: number, y: number): V3 => [s + d, y, t];
			f.of(RAILING);
			f.bar(p(0, 0), p(0, RAIL_TOP), [1, 0, 0], 0.05, 0.05);
			f.bar(p(0, RAIL_TOP), p(step, RAIL_TOP), [0, 0, 1], 0.065, 0.03);
			f.bar(p(0, 0.14), p(step, 0.14), [0, 0, 1], 0.045, 0.02);
			f.bar(p(0, 0.92), p(step, 0.92), [0, 0, 1], 0.045, 0.02);
			if (!fine) continue;
			const bars = 14;
			for (let i = 1; i < bars; i++)
				f.bar(p((step * i) / bars, 0.14), p((step * i) / bars, 0.92), [1, 0, 0], 0.016, 0.016);
		}
	}
	f.place = null;
}

/** Where the lamps burn: over the kerb, alternately left and right. */
export const LAMP_HIGH = 7.6;
export function lampsAt(): V3[] {
	const out: V3[] = [];
	for (let i = 0; i <= SPANS + 1; i++) {
		const s = Math.min(i * SPAN, NORTH - 6);
		const side = i % 2 ? 1 : -1;
		const [x, z] = at(s, side * 5.2);
		out.push([x, level(s) + LAMP_HIGH, z]);
	}
	for (const [s, side] of [
		[-30, 1],
		[-62, -1],
		[-94, 1],
		[238, -1],
		[266, 1]
	] as const) {
		const { x, z } = street(s, side * 5.2);
		out.push([x, level(s) + LAMP_HIGH, z]);
	}
	return out;
}

export function lamps(f: Form): void {
	f.place = onRoad;
	const post = (s: number, side: number) => {
		const t = side * (EDGE - 0.35);
		f.of(POLE);
		f.rod(
			[
				[s, 0, t],
				[s, 1.1, t],
				[s, 1.15, t],
				[s, LAMP_HIGH - 0.5, t],
				[s, LAMP_HIGH - 0.1, t - side * 0.4],
				[s, LAMP_HIGH + 0.05, t - side * 1.4]
			],
			[0.09, 0.09, 0.062, 0.045, 0.04, 0.035],
			8
		);
		f.box(
			[s - 0.14, LAMP_HIGH, side * 5.2 - 0.34],
			[s + 0.14, LAMP_HIGH + 0.12, side * 5.2 + 0.34]
		);
		f.of(LIGHT);
		f.box(
			[s - 0.11, LAMP_HIGH - 0.03, side * 5.2 - 0.28],
			[s + 0.11, LAMP_HIGH + 0.01, side * 5.2 + 0.28],
			't'
		);
	};
	for (let i = 0; i <= SPANS + 1; i++) post(Math.min(i * SPAN, NORTH - 6), i % 2 ? 1 : -1);
	post(-30, 1);
	post(-62, -1);
	post(-94, 1);
	post(238, -1);
	post(266, 1);
	f.place = null;
}
