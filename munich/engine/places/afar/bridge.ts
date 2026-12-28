// The Hackerbruecke from the roofs of the next quarter: its street and the six arches on each side.
import type { HeightAt } from '../../../city/height';
import { ARCH, at, CROWN, EDGE, level, RAMPS, SPAN, SPANS, street } from '../../hacker/plan';
import type { Sheet, V3 } from './sheet';

const [STREET, IRON, STONE] = [0x6d6b67, 0x59625c, 0x9a8f7c];
const STEP = 12;

export function farBridge(sheet: Sheet, land: HeightAt): void {
	const { from, to } = RAMPS;
	const edge = (s: number, side: number, down = 0): V3 => {
		const { x, z } = street(s, side * EDGE);
		return [x, level(s) - down, z];
	};
	for (let s = from; s < to; s += STEP) {
		const next = Math.min(s + STEP, to);
		sheet.quad(STREET, edge(s, -1), edge(next, -1), edge(next, 1), edge(s, 1));
		for (const side of [-1, 1])
			sheet.quad(STONE, edge(s, side), edge(next, side), edge(next, side, 1.2), edge(s, side, 1.2));
	}
	for (const side of [-1, 1])
		for (let k = 0; k <= SPANS; k++) {
			const [x, z] = at(k * SPAN, side * ARCH);
			const high = level(k * SPAN);
			sheet.bar(STONE, [x, land(x, z), z], [x, high, z], 2.4);
			if (k === SPANS) break;
			const on = (u: number): V3 => {
				const s = (k + u) * SPAN;
				const [a, b] = at(s, side * ARCH);
				return [a, level(s) + CROWN * 4 * u * (1 - u), b];
			};
			for (let i = 0; i < 6; i++) sheet.bar(IRON, on(i / 6), on((i + 1) / 6), 0.8);
		}
}
