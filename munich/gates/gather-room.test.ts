// What the gathering of frames (engine/render/gather) costs a phone, and that a computer has none of
// it. Drawn on a card of paper: bytes are counted, and every shader is read as it was sent.
import { expect, test } from 'bun:test';
import {
	BoxGeometry,
	Mesh,
	MeshStandardMaterial,
	NormalBlending,
	OneFactor,
	PerspectiveCamera,
	ReverseSubtractEquation,
	Scene,
	Vector2,
	Vector3,
	WebGLRenderer,
	type WebGLRenderTarget,
	ZeroFactor
} from 'three';
import { airFor } from '../engine/air';
import { Governor } from '../engine/governor';
import type { Quality } from '../engine/part';
import { flows, GLIMPSE, Movers } from '../engine/render/gather/movers';
import { Pipeline } from '../engine/render/pipeline';
import { LEVELS } from '../engine/render/quality';
import { DAY, sunAt } from '../engine/sun';
import { weathered } from '../engine/surface';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';

paperPage();
const sun = sunAt(DAY.summer, 12);
const air = airFor('summer', 'clear', 12, sun);

/** A pipeline with one box to draw, on a card that remembers every shader. */
function machine(gathers: boolean) {
	const canvas = paperCanvas(64, 64);
	const gl = canvas.getContext('webgl2')!;
	const book = keepBook(gl);
	const said: string[] = [];
	const source = gl.shaderSource.bind(gl);
	gl.shaderSource = (shader, text) => {
		said.push(text);
		source(shader, text);
	};
	const renderer = new WebGLRenderer({ canvas, depth: !gathers });
	const [scene, camera] = [new Scene(), new PerspectiveCamera()];
	// Two alike, of which one moves; and a pane before them.
	const [paint, wall] = [0, 1].map(() =>
		weathered(new MeshStandardMaterial({ alphaToCoverage: true }))
	) as [MeshStandardMaterial, MeshStandardMaterial];
	new Movers().drawnBy(paint, 'mover = 1;');
	const [pane, pond] = [0.3, 0.8].map(
		(opacity) => new MeshStandardMaterial({ transparent: true, opacity })
	) as [MeshStandardMaterial, MeshStandardMaterial];
	flows(pond);
	const brook = new MeshStandardMaterial();
	flows(brook, 'vViewPosition.z > 1.0');
	for (const [i, material] of [paint, wall, pane, pond, brook].entries()) {
		const box = new Mesh(new BoxGeometry(), material);
		box.position.set(i === 1 ? 1 : 0, 0, i < 2 ? -5 : -3);
		scene.add(box);
	}
	const pipeline = new Pipeline(renderer, scene, camera, gathers);
	let time = 0;
	/** Bytes of the card's pictures once some frames of this size are drawn. */
	const draw = (size: [w: number, h: number, ratio: number, screen?: number], quality: Quality) => {
		pipeline.size(...size);
		camera.aspect = size[0] / size[1];
		camera.updateProjectionMatrix();
		for (let i = 0; i < 3; i++) {
			const look = new Vector3(0, 0, -5);
			time += 1 / 30;
			pipeline.render({ dt: 1 / 30, time, camera, look, above: 2, sun, air, quality });
		}
		const { textures, surfaces } = book.held();
		return textures + surfaces;
	};
	return { said, pane, pond, renderer, canvas, pipeline, camera, draw };
}

/** What the steps after the scene take for the share of direct light. */
const shareIn = (said: string[]) =>
	new Set(
		said.flatMap((text) => /float shareOf\(float a\) \{\s*(.*?)\s*\}/s.exec(text)?.[1] ?? [])
	);

// This one first: what a phone installs holds for the whole page.
test('a computer draws as ever: no shader knows of it, and each grade has its samples', () => {
	const { said, pane, renderer, pipeline, camera, draw } = machine(false);
	const { getDrawingBufferSize } = renderer;
	for (const quality of ['high', 'medium', 'low'] as const) {
		draw([320, 200, 1.5], quality);
		const { lit, gather } = pipeline as unknown as { lit: { samples: number }; gather?: object };
		expect([quality, lit.samples, gather]).toEqual([quality, LEVELS[quality].samples, undefined]);
	}
	expect(said.length).toBeGreaterThan(10);
	for (const word of ['finerLook', 'uFiner', 'uDice', 'vMover', 'uTurn[', 'nearest('])
		expect([word, said.filter((text) => text.includes(word)).length]).toEqual([word, 0]);
	expect([pane.blending, pane.blendSrcAlpha]).toEqual([NormalBlending, null]);
	expect(shareIn(said)).toEqual(new Set(['return a;']));
	// The film still writes how bright a colour is, and the last step still smooths by it.
	expect(said.some((text) => text.includes('vec4(c, dot(c, vec3(0.299, 0.587, 0.114)))'))).toBe(
		true
	);
	expect(said.some((text) => text.includes('vec4 smoothed('))).toBe(true);
	expect(renderer.getDrawingBufferSize).toBe(getDrawingBufferSize);
	expect([camera.projectionMatrix.elements[8], camera.projectionMatrix.elements[9]]).toEqual([
		0, 0
	]);
	// Nor does a grade that is asked for by name on a phone, or a mouse.
	for (const [asked, phone] of [
		['high', true],
		['balanced', true],
		['auto', false],
		['lite', false]
	] as const)
		expect(Governor.as(asked, 2, phone, 1e6).screen).toBe(0);
});

test('two pictures as fine as the screen take less than a finer drawn one took', () => {
	const { said, pane, pond, renderer, canvas, pipeline, camera, draw } = machine(true);
	// At most a million and a half pixels were drawn before, with two samples each.
	for (const [points, pixels, before] of [
		[[1180, 820], 2, 1.159],
		[[393, 852], 3, 1.5]
	] as const) {
		const [w, h] = points;
		const g = Governor.as('auto', pixels, true, w * h);
		const most = (g as unknown as { most: number }).most;
		const old = draw([w, h, before], 'low');
		const bare = draw([8, 8, 1], 'low');
		const now = draw([w, h, most, g.screen], 'low');
		expect((now - bare) / (old - bare)).toBeLessThan(0.9);
		expect([canvas.width, canvas.height]).toEqual([w, h].map((n) => Math.floor(n * g.screen)));
		// Whoever asks how many pixels there are means the drawn ones.
		expect(renderer.getDrawingBufferSize(new Vector2()).x).toBe(Math.round(w * most));
		// Fewer drawn pixels are no reason to make the screen's own pictures anew.
		const { kept } = (pipeline as unknown as { gather: { kept: WebGLRenderTarget[] } }).gather;
		let anew = 0;
		for (const target of kept) target.addEventListener('dispose', () => anew++);
		draw([w, h, g.ratio * 0.8, g.screen], 'low');
		expect(anew).toBe(0);
		expect(camera.projectionMatrix.elements[8]).toBe(0);
	}
	for (const word of ['finerLook', 'uFiner', 'uDice', 'vMover', 'uTurn[', 'nearest('])
		expect([word, said.some((text) => text.includes(word))]).toEqual([word, true]);
	// The one that stands still has a program of its own, and whose way back a pixel has is not mixed
	// with the pane before it.
	const walls = said.filter(
		(text) => text.includes('finerLook') && text.includes('#define STANDARD')
	);
	expect(new Set(walls.map((text) => text.includes('vMover')))).toEqual(new Set([true, false]));
	// A drop of rain counts for as much as it covers: were it all sun, lamps would leave it dark.
	const [text = ''] = shareIn(said);
	const share = new Function(...['a', 'min', 'abs', 'mod'], text.replace(/(\d)\.0\b/g, '$1')) as (
		a: number,
		...how: ((a: number, b: number) => number)[]
	) => number;
	const of = (a: number) => share(a, Math.min, Math.abs, (x, y) => x % y);
	expect([0.3, 0.3 + 2 * 7, 0.2 * GLIMPSE, -0.9 * GLIMPSE].map(of)).toEqual([
		0.3,
		expect.closeTo(0.3, 5),
		expect.closeTo(0.2, 5),
		expect.closeTo(0.9, 5)
	]);
	// A phone that is told to draw as a computer has several samples: no place may get into their mean.
	expect(
		said.filter((t) => t.includes('2.0 * vMover') && !t.includes('uDice.x * 2.0 * vMover'))
	).toEqual([]);
	expect([pane.blendSrcAlpha, pane.blendDstAlpha]).toEqual([ZeroFactor, OneFactor]);
	// Where it is no water, a surface of water is ground like any other.
	expect(
		said.some((text) => text.includes('(vViewPosition.z > 1.0 ? uDice.x * 2.0 * vMover : 0.0)'))
	).toBe(true);
	// Water that is mixed in says so by taking off more than there ever is.
	expect(pond.blendEquationAlpha).toBe(ReverseSubtractEquation);
	expect(pond.blendAlpha).toBeGreaterThan(1000);
	expect(shareIn(said)).not.toContain('return a;');
	expect(shareIn(said).size).toBe(1);
});
