// What a neck and the cloth around it are told of the head over them (look/chin.glsl.ts): by every
// corner that has a part in it, in every grade of every piece, and so that it arrives.
import './folk/measured';
import { expect, test } from 'bun:test';
import { CORNERS, LIBRARY_WIDTH } from '../engine/people/library';
import { CHIN, TELLS } from '../engine/people/look/chin.glsl';
import type { V3 } from '../engine/people/models/shape';
import { PERSON_VERTEX } from '../engine/people/people-glsl';
import { MODELS } from '../engine/people/pieces';
import { shaderOf } from './folk/shader';

const { aroundNeck } = shaderOf<{ aroundNeck: (...at: V3) => number }>(CHIN, 'aroundNeck');
const { knowsHead } = shaderOf<{ knowsHead: (paint: number, bone: number, y: number) => number }>(
	PERSON_VERTEX,
	'knowsHead'
);
const STRIDE = LIBRARY_WIDTH / CORNERS;
/** Shares of three corners in places all over a triangle. */
const WITHIN = Array.from({ length: 49 }, (_, k): V3 => {
	const [a, b] = [(k % 7) / 6, Math.floor(k / 7) / 6];
	return [a, b, 1 - a - b];
}).filter(([, , c]) => c > -0.001);

test('every corner of a triangle that lies around a neck knows of the head over it', () => {
	// One that did not would leave its neighbours' places halfway to nowhere: right under the chin.
	const isTop = (paint: number) => Math.floor(paint) % 10 === 2;
	const none = new Set<string>();
	let all = 0;
	for (const { name, make, closest } of MODELS)
		for (const fine of closest ? (['closest', true, false] as const) : [true, false]) {
			const { data, triangles } = make(fine);
			for (let t = 0; t < triangles; t++) {
				const three = [0, 1, 2].map((k) => {
					const o = (t * 3 + k) * STRIDE;
					const p: V3 = [data[o]!, data[o + 1]!, data[o + 2]!];
					return { p, paint: data[o + 4]!, bone: (data[o + 5]! % 1024) % 32 };
				});
				if (!three.every(({ paint }) => isTop(paint)) || three.every(({ p }) => p[1] < 1.36))
					continue;
				const place = (w: V3, k: number) => three.reduce((a, { p }, j) => a + p[k]! * w[j]!, 0);
				if (!WITHIN.some((w) => aroundNeck(place(w, 0), place(w, 1), place(w, 2)) > 0.02)) continue;
				all++;
				if (three.some(({ p, paint, bone }) => !knowsHead(paint, bone, p[1])))
					none.add(`${name} ${fine}`);
			}
		}
	expect(all).toBeGreaterThan(10000);
	expect([...none]).toEqual([]);
	expect(PERSON_VERTEX).toContain('if (knowsHead(b.x, first, a.y) > 0.5) headOver(');
});

test('cloth says in one number whether it is light, whose it is and how far the head has moved', () => {
	const { tellCloth } = shaderOf<{
		tellCloth: (light: number, child: number, up: number) => number;
	}>(TELLS, 'tellCloth');
	const { childHere, movedUp } = shaderOf<{
		childHere: (told: number) => number;
		movedUp: (told: number) => number;
	}>(CHIN, 'childHere', 'movedUp');
	for (const light of [0, 1])
		for (const child of [0, 1])
			for (const up of [-0.3, -0.1, -0.00001, 0, 0.00001, 0.06, 0.1, 0.3]) {
				const told = tellCloth(light, child, up);
				// The look of cloth asks for that alone (look/cloth.glsl.ts, look/folds.glsl.ts).
				expect([light, child, up, told > 0.5]).toEqual([light, child, up, light === 1]);
				expect([light, child, up, childHere(told)]).toEqual([light, child, up, child]);
				if (Math.abs(up) < 0.11) expect(movedUp(told)).toBeCloseTo(up, 6);
			}
});
