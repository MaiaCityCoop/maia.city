// The haze lets the map run out into open country. It must not paint that country over a place
// that has been built in full, even where such a place lies on the map's rim or beyond it.
import { expect, test } from 'bun:test';
import { BOX } from '../engine/lake/place';
import { WORLD } from '../city/geo';
import { LAND_GLSL, rimAt } from '../engine/sky/land.glsl';

test('no open country is painted over the lake and its beer garden', () => {
	for (const [x, z] of [
		[1537, -2448],
		[1668, -2650],
		[1671, -2547],
		[1688, -2566],
		[BOX.minX, BOX.minZ],
		[BOX.maxX, BOX.maxZ]
	] as const)
		expect(rimAt(x, z)).toBe(0);
});

test('nor over the stadium of Giesing and the streets around it', () => {
	for (const x of [-420, -240, -82, 20, 160, 300])
		for (const z of [2700, 2860, 2947, 3020, 3090]) expect([x, z, rimAt(x, z)]).toEqual([x, z, 0]);
});

test('the map still fades out everywhere else', () => {
	expect(rimAt(0, 0)).toBe(0);
	expect(rimAt(-2800, 0)).toBe(1);
	expect(rimAt(0, WORLD.maxZ - 10)).toBe(1);
	expect(rimAt(-1500, -2550)).toBe(1);
	// The country comes back softly behind the lake, without an edge one could see.
	const out = [0, 60, 120, 180, 400].map((d) => rimAt(BOX.maxX + d, BOX.minZ - 200));
	expect([...out].sort((a, b) => a - b)).toEqual(out);
});

test('the shader asks the same question', () => {
	expect(LAND_GLSL).toContain(`${BOX.minX.toFixed(1)}, ${BOX.minZ.toFixed(1)}`);
});

test('past the rim the open country replaces the ground, it is not mixed with it', () => {
	// mix(broken, land, 1.0) is still broken: one lost number far out drew a black band along the
	// whole horizon. Only a real choice gets rid of it.
	expect(LAND_GLSL).toContain('rim < 1.0 ? mix(ground, land, rim) : land');
});
