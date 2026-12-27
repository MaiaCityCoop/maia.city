// The map of heights, from which every corner knows how much sky the houses leave it. A phone draws it
// seldom while the city grows, and once more as soon as it stands.
import { afterEach, expect, test } from 'bun:test';
import { Camera, Group, Scene, type WebGLRenderer } from 'three';
import { lighten } from '../engine/render/carry';
import type { Casting } from '../engine/render/casting';
import { Heights } from '../engine/render/heights';

const clock = performance.now;
afterEach(() => {
	performance.now = clock;
	lighten(false);
});

/** A city that grows on a machine; `looks` draws a frame that many milliseconds after its start. */
function growing(small: boolean) {
	lighten(small, small ? 'pocket' : undefined);
	let maps = 0;
	const renderer = { setRenderTarget() {}, render() {} } as never as WebGLRenderer;
	const scene = new Scene();
	const heights = new Heights(renderer, scene, { draw: () => maps++ } as never as Casting);
	return {
		heights,
		adds: () => scene.add(new Group()),
		looks(at: number) {
			performance.now = () => at;
			heights.update(new Camera());
			return maps;
		}
	};
}

test('a phone draws the map of heights seldom while the city grows', () => {
	const { adds, looks } = growing(true);
	expect(looks(0)).toBe(1);
	adds();
	expect([looks(1000), looks(7000)]).toEqual([1, 1]);
	expect(looks(9000)).toBe(2);
});

test('when the city stands, the houses that came last are on the map at once', () => {
	// They are drawn for it, so their corners go to the card and leave the page: 23 MB at the lake.
	const { heights, adds, looks } = growing(true);
	looks(0);
	adds();
	expect(looks(4000)).toBe(1);
	heights.stands();
	expect(looks(4016)).toBe(2);
	// Only once: afterwards parts come and go with whoever walks, and each map costs memory.
	adds();
	heights.stands();
	expect(looks(5000)).toBe(2);
	expect(looks(13_000)).toBe(3);
});

test('a computer draws it whenever a part comes', () => {
	const { adds, looks } = growing(false);
	looks(0);
	adds();
	expect(looks(16)).toBe(2);
});
