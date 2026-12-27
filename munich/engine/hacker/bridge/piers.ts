// What the bridge stands on: pairs of stone pillars between the tracks, the abutment in the
// south, and in the north three vaults of concrete under which one walks to the platform.
import type { HeightAt } from '../../../city/height';
import type { Form, V3 } from '../kit/form';
import { ARCH, at, EDGE, FOOT, level, LONG, NORTH, SPAN, SPANS, VAULT, VAULTS } from '../plan';
import { upright } from './deck';
import { BAR, CAP, CONCRETE, PLATE, STONE } from './paint';

/** Half the size of a pillar along and across the bridge, at its top. */
export const PILLAR = { along: 0.95, across: 1.35 } as const;

function pillar(f: Form, s: number, t: number, low: number, top: number): void {
	f.place = upright;
	const { along, across } = PILLAR;
	const body = (y0: number, y1: number, more: number) =>
		f.box([s - along - more, y0, t - across - more], [s + along + more, y1, t + across + more]);
	f.of(STONE);
	body(low - 0.6, low + 0.9, 0.22);
	body(low + 0.9, top - 0.5, 0);
	f.of(CAP);
	body(top - 0.5, top - 0.36, 0.08);
	body(top - 0.36, top - 0.06, 0.18);
	// The bearing itself: two plates of iron and the pin between them.
	f.of(PLATE);
	f.box([s - 0.7, top - 0.06, t - 0.45], [s + 0.7, top + 0.02, t + 0.45]);
	f.place = null;
}

export function piers(f: Form, land: HeightAt, fine: boolean): void {
	for (let i = 0; i <= SPANS; i++) {
		const s = i * SPAN;
		const top = level(s) + FOOT;
		const ground = land(...at(s, 0));
		if (i === 0 || i === SPANS) abutment(f, s, i ? 1 : -1, ground, top);
		else {
			for (const t of [-ARCH, ARCH]) pillar(f, s, t, land(...at(s, t)), top);
			if (fine) tieBeam(f, s, top);
		}
	}
	vaults(f, land);
}

/** Between the two pillars a girder keeps the bearings apart. */
function tieBeam(f: Form, s: number, top: number): void {
	f.place = upright;
	f.of(BAR);
	for (const y of [top - 0.12, top - 0.9])
		f.bar([s, y, -ARCH + 1.35], [s, y, ARCH - 1.35], [1, 0, 0], 0.22, 0.12);
	const n = 5;
	const wide = 2 * (ARCH - 1.35);
	for (let k = 0; k < n; k++) {
		const [a, b] = [-wide / 2 + (wide * k) / n, -wide / 2 + (wide * (k + 1)) / n];
		f.bar([s, top - 0.12, a], [s, top - 0.9, b], [1, 0, 0], 0.09, 0.02);
		f.bar([s, top - 0.9, a], [s, top - 0.12, b], [1, 0, 0], 0.09, 0.02);
	}
	f.place = null;
}

function abutment(f: Form, s: number, way: number, ground: number, top: number): void {
	f.place = upright;
	f.of(STONE);
	const [a, b] = way < 0 ? [s - 1.6, s + 0.95] : [s - 0.95, s + 1];
	f.box([a, ground - 0.6, -EDGE], [b, top - 0.06, EDGE], 'b');
	f.of(CAP);
	f.box([a, top - 0.06, -EDGE - 0.1], [b + (way < 0 ? 0.12 : 0), top + 0.12, EDGE + 0.1], 'b');
	// The wall behind the bearings carries the street.
	f.of(STONE);
	const back = way < 0 ? [s - 1.6, s - 0.75] : [s + 0.75, s + 1];
	f.box([back[0]!, top + 0.12, -EDGE], [back[1]!, level(s) - 0.02, EDGE], 'bt');
	f.place = null;
}

/** Three round openings one after the other, open to both sides of the street. */
function vaults(f: Form, land: HeightAt): void {
	f.place = upright;
	const steps = 12;
	const half = VAULT / 2 - 0.8;
	for (let i = 0; i < VAULTS; i++) {
		const mid = LONG + 1 + VAULT * (i + 0.5);
		const low = land(...at(mid, 0)) - 0.6;
		const crown = level(mid + (i ? half * 0.7 : 0)) - 0.75;
		const spring = Math.max(crown - 2.1, low + 1.5);
		const curve = Array.from({ length: steps + 1 }, (_, k): [number, number] => {
			const a = Math.PI * (1 - k / steps);
			return [mid + Math.cos(a) * half, spring + Math.sin(a) * (crown - spring)];
		});
		f.of(CONCRETE);
		for (let k = 0; k < steps; k++) {
			const [[s0, y0], [s1, y1]] = [curve[k]!, curve[k + 1]!];
			f.quad([s0, y0, -EDGE], [s1, y1, -EDGE], [s1, y1, EDGE], [s0, y0, EDGE]);
			for (const side of [-1, 1]) {
				const t = side * EDGE;
				const face: V3[] = [
					[s0, y0, t],
					[s1, y1, t],
					[s1, level(s1) + 0.02, t],
					[s0, level(s0) + 0.02, t]
				];
				if (side > 0) f.quad(face[0]!, face[1]!, face[2]!, face[3]!, uvOf(face));
				else
					f.quad(face[1]!, face[0]!, face[3]!, face[2]!, uvOf([1, 0, 3, 2].map((n) => face[n]!)));
			}
		}
		for (const [edge, way] of [
			[mid - VAULT / 2, 1],
			[mid + VAULT / 2, -1]
		] as const) {
			const inner = edge + way * 0.8;
			const t = way * EDGE;
			f.quad([inner, low, -t], [inner, spring, -t], [inner, spring, t], [inner, low, t]);
			const [a, b] = [Math.min(edge, inner), Math.max(edge, inner)];
			f.box([a, low, -EDGE], [b, level((a + b) / 2) + 0.01, EDGE], 'tbew');
		}
	}
	f.of(CAP);
	for (const side of [-1, 1])
		for (let s = LONG; s < NORTH; s += 4) {
			const e = Math.min(s + 4, NORTH);
			f.bar(
				[s, level(s) - 0.04, side * EDGE],
				[e, level(e) - 0.04, side * EDGE],
				[0, 0, 1],
				0.3,
				0.2
			);
		}
	f.place = null;
}
const uvOf = (face: readonly V3[]) => face.map(([s, y]) => [s, y] as const);
