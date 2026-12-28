// What a gathered picture takes of a small machine's card, counted on a card of paper: every pixel
// that is drawn and every pixel that is shown has a price in bytes, and the governor may not ask for
// more than the picture took before its frames were gathered (engine/render/gather).
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { airFor } from '../engine/air';
import { Governor } from '../engine/governor';
import type { Frame } from '../engine/part';
import { type Pass, Pipeline } from '../engine/render/pipeline';
import { Clouds } from '../engine/sky/clouds';
import { DAY, sunAt } from '../engine/sun';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';

/** Until December 2026: bytes for each pixel drawn at grade low, with one canvas pixel to each of
 * them; at most 1.3 million of them, and never more than 1.5 to one of the page's. */
const BEFORE = { drawn: 66.3, shown: 16, most: 1.3e6, sharp: 1.5 };
/** Safari keeps three pictures of a canvas, one shown, one waiting and one being drawn, of four bytes
 * a pixel; and one of depth as large, if the page did not say that it needs none. No page can count
 * them, so this is a sum and not a measurement. */
const canvasBytes = (depth: boolean) => 3 * 4 + (depth ? 4 : 0);
/** Points of the page, and pixels of the screen to each. */
const SCREENS: Record<string, [wide: number, high: number, pixels: number]> = {
	'iPad 10.9': [1180, 820, 2],
	'iPad mini': [1133, 744, 2],
	'iPad Pro 13': [1376, 1032, 2],
	'iPhone 15': [393, 852, 3],
	'iPhone 16 Pro Max': [440, 956, 3]
};

let back: () => void;
let clouds: Clouds;
beforeAll(() => {
	back = paperPage();
	// A second to shape them; every card gets pictures of its own for them all the same.
	clouds = new Clouds();
	// Their light and their shadow are painted once and kept; only the first card pays for those.
	drawn([64, 64, 1, 2]);
});
afterAll(() => back());

type Size = [wide: number, high: number, ratio: number, screen?: number];
/** Some frames of an empty city with clouds over it, and a step that has nothing to do by day; the
 * same page may have drawn another size `before`. */
function drawn(size: Size, hour = 12, before?: Size) {
	const canvas = paperCanvas(size[0], size[1]);
	const gl = canvas.getContext('webgl2')!;
	const book = keepBook(gl);
	const calls: string[] = [];
	const renderer = new WebGLRenderer({ canvas, context: gl });
	const camera = new PerspectiveCamera(50, size[0] / size[1], 0.3, 9000);
	const pipeline = new Pipeline(renderer, new Scene(), camera, true);
	const pass = (name: string, more: Partial<Pass> = {}): Pass => ({
		render: (by, { colour }, to) => {
			if (colour === to.texture) throw new Error('reads what it draws');
			by.setRenderTarget(to);
			calls.push(name);
		},
		size: () => {},
		dispose: () => {},
		...more
	});
	pipeline.join(pass('sky', { size: (w, h) => clouds.size(w, h) }));
	pipeline.join(pass('lamps', { idle: () => hour === 12 }));
	const sun = sunAt(DAY.summer, hour);
	const frame: Frame = {
		...{ dt: 1 / 30, time: 5, camera, look: new Vector3(), above: 2, quality: 'low', sun },
		air: airFor('summer', 'clear', hour, sun)
	};
	for (const it of before ? [before, size] : [size]) {
		pipeline.size(...it);
		for (let i = 0; i < 2; i++) {
			clouds.update(renderer, frame);
			pipeline.render(frame);
		}
	}
	return { bytes: [...book.pieces.values()].reduce((sum, it) => sum + it.bytes, 0), calls };
}
/** Bytes for one pixel more, so that what has a size of its own does not count. */
const POINTS = 600 * 600;
const prices = () => {
	const [one, finer, wider] = [
		[1, 1],
		[2, 1],
		[1, 2]
	].map(([ratio, screen]) => drawn([600, 600, ratio!, screen]).bytes) as [number, number, number];
	return { draws: (finer - one) / (3 * POINTS), shows: (wider - one) / (3 * POINTS) };
};

test('a pixel drawn costs 27 bytes where it cost 66, and one shown costs 8', () => {
	const { draws, shows } = prices();
	expect(draws).toBeGreaterThan(26);
	expect(draws).toBeLessThan(27.3);
	expect(shows).toBeCloseTo(8, 3);
});

test('no screen asks for more bytes than before, and each shows more than twice the pixels', () => {
	const { draws, shows } = prices();
	for (const [name, [wide, high, pixels]] of Object.entries(SCREENS)) {
		const points = wide * high;
		const was = Math.min(points * Math.min(pixels, BEFORE.sharp) ** 2, BEFORE.most);
		const g = Governor.as('auto', pixels, true, points);
		for (let i = 0; i < 60 * 60; i++) g.frame(1000 / 60);
		const [few, many] = [points * g.ratio ** 2, points * g.screen ** 2];
		const own = few * draws + many * shows;
		// The page's own pictures by a third, and with a canvas nobody can count from here still some.
		expect(`${name}: ${own < was * BEFORE.drawn * 0.7}`).toBe(`${name}: true`);
		const all = own + many * canvasBytes(false);
		expect(`${name}: ${all < was * (BEFORE.drawn + BEFORE.shown)}`).toBe(`${name}: true`);
		expect(many / was).toBeGreaterThan(2);
	}
});

test('no step reads the picture it draws, and one that would only copy is left out', () => {
	expect(drawn([64, 64, 1, 2]).calls).toEqual(['sky', 'sky']);
	expect(drawn([64, 64, 1, 2], 22).calls).toEqual(['sky', 'lamps', 'sky', 'lamps']);
	// Without the gathering every step is asked, as on a computer.
	expect(drawn([64, 64, 1]).calls).toEqual(['sky', 'lamps', 'sky', 'lamps']);
});

test('a phone that is told to draw as a computer gets its pictures back, and nothing is left', () => {
	const [plain, gathered]: Size[] = [
		[64, 64, 1],
		[64, 64, 1, 2]
	];
	expect(drawn(plain!, 12, gathered).bytes).toBe(drawn(plain!).bytes);
	expect(drawn(gathered!, 12, plain).bytes).toBe(drawn(gathered!).bytes);
});
