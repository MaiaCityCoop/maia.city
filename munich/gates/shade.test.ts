// Shade in a street is lit by two things: the strip of sky above it and the walls around it, which
// send sunlight on. Held to photographs of Munich's pedestrian street, sun and shade on one paving.
import { expect, test } from 'bun:test';
import { Color, Scene } from 'three';
import type { Air } from '../engine/part';
import { Light } from '../engine/sky/light';
import { sky } from '../engine/sky/uniforms';

const CLEAR = { season: 'summer', cover: 0.2, fog: 0, rain: 0, snow: 0, snowfall: 0 };

/** Light on the paving in the sun and in the shade, where a street leaves a third of the sky. */
function street(hour: number, seen = 0.35) {
	const light = new Light(new Scene());
	light.set({ ...CLEAR, hour } as Air);
	const open = sky.uFill.value.clone();
	const walls = sky.uWalls.value;
	const shade = new Color(
		open.r * (seen + (1 - seen) * walls.r),
		open.g * (seen + (1 - seen) * walls.g),
		open.b * (seen + (1 - seen) * walls.b)
	).multiplyScalar(Math.PI);
	const up = Math.max(light.dir.y, 0) * light.sun.intensity;
	const sun = light.sun.color.clone().multiplyScalar(up).add(shade);
	return { shade, sun, light };
}
const blue = (c: Color) => c.b / c.r;
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

test('shade in a street is a little bluer than the sun beside it, not blue', () => {
	for (const hour of [10, 13, 16]) {
		const { shade, sun } = street(hour);
		// Kaufingerstrasse, photographs of 2014 and 2015: 1.41 and 1.47.
		expect([hour, blue(shade) / blue(sun) > 1.2]).toEqual([hour, true]);
		expect([hour, blue(shade) / blue(sun) < 1.8]).toEqual([hour, true]);
	}
});

test('sun and shade in a street lie one to two stops apart, as in the photographs', () => {
	for (const hour of [10, 13, 16]) {
		const { shade, sun } = street(hour);
		// 1.33 and 1.06 there; a clear sky without the clouds of those two days has a little more.
		const stops = Math.log2(luma(sun) / luma(shade));
		expect([hour, stops > 1, stops < 2.1]).toEqual([hour, true, true]);
	}
});

test('walls never send on more light than reaches them, at any hour', () => {
	for (let hour = 0; hour < 24; hour += 0.5) {
		const { light } = street(hour);
		const { r, g, b } = sky.uWalls.value;
		for (const v of [r, g, b]) expect([hour, v >= 0.02 && v < 4]).toEqual([hour, true]);
		const sent = luma(sky.uWalls.value.clone().multiply(sky.uFill.value)) * Math.PI;
		const comes = light.sun.intensity + luma(sky.uFill.value) * Math.PI;
		expect([hour, sent < comes]).toEqual([hour, true]);
	}
});
