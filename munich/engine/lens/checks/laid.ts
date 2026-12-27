// Checks on how the lens is laid into the engine: the lines of other files it counts on, the loop
// that leaves it out while nobody films, and the arithmetic of what those lines do.
import { expect } from 'bun:test';
import type { Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import { type Taken, takenAt, type Taking } from '../../../film/lens';
import type { Frame } from '../../part';
import { camera, hold, Lens } from '..';
import { dropsAt, WORDS } from '../drops';
import { dropLook } from '../front';
import { DEVELOP, DEVELOPED, FALLING, FINISH, POOL, SHINE } from '../joins';
import { openFor } from '../optics';
import { type Step, through } from '../passes';

const text = (path: string) => Bun.file(new URL(`../../${path}`, import.meta.url)).text();
const flat = { height: () => 0 };
const ride = (shutter: number): Taking => ({
	...{ id: 'ride', place: 'a street', lasts: 10, layers: ['map'], cues: [] },
	world: { hour: 12, season: 'summer', weather: 'clear' },
	keys: [
		{ eye: [0, 2, 0], look: [0, 2, -10] },
		{ eye: [80, 2, 0], look: [80, 2, -10] }
	],
	take: { lens: { shutter, mm: 50, stop: 1.8, focus: 4 } }
});

/** The eye's share of the exposure, as the joined line has it, for a picture this many stops dark. */
function opened(stops: number, held: number): number {
	const code = DEVELOP[1]!.code.replaceAll('float ', 'let ').replace('vExposure *= uStop;', '');
	const run = new Function(
		...['uHeld', 'uExposure', 'uAdapt', 'sum', 'all', 'exp2', 'log2', 'clamp', 'mix'],
		`let vExposure; ${code} return vExposure;`
	);
	const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
	const mix = (a: number, b: number, t: number) => a + (b - a) * t;
	const sum = Math.log2(0.2) - stops;
	return run(held, 1, 0.6, sum, 1, (v: number) => 2 ** v, Math.log2, clamp, mix) as number;
}

/** A step that writes down when it is run and hands the picture on. */
const noted = (name: string, ran: string[]): Step => ({
	render: () => void ran.push(name),
	size: () => {},
	dispose: () => {}
});

function loops(): void {
	const [from, a, b] = [{}, {}, {}].map((_, i) => ({ texture: { id: i } as unknown as Texture }));
	const spare = [a, b] as unknown as WebGLRenderTarget[];
	const ran: string[] = [];
	const said: string[] = [];
	const lens = new Lens();
	lens.render = () => void ran.push('lens');
	const run = (steps: Step[]) => {
		ran.length = said.length = 0;
		const { texture } = from!;
		const seen = { colour: texture, depth: texture, seen: texture };
		const timer = { step: (name: string) => void said.push(name) };
		return through(null as unknown as WebGLRenderer, steps, seen, spare, {} as Frame, timer);
	};
	hold(null);
	// Nobody films: not one step, and the picture is the very same one.
	expect(run([lens])).toBe(from!.texture);
	expect([ran, said]).toEqual([[], []]);
	expect(run([noted('air', ran), lens])).toBe(b!.texture);
	expect(ran).toEqual(['air']);
	hold(takenAt(ride(180), 5, flat));
	expect(run([noted('air', ran), lens])).toBe(a!.texture);
	expect([ran, said]).toEqual([['air', 'lens'], ['lens']]);
	hold(null);
	expect(camera.now).toBeNull();
	lens.dispose();
}

export const LAID: [name: string, check: () => void | Promise<void>][] = [
	[
		'the lens knows how the picture is developed, and finds the lines it joins',
		async () => {
			const develop = await text('render/develop.ts');
			const how = /toneMappingExposure \* \(([\d.]+) - ([\d.]+) \* air\.night\)/.exec(develop)!;
			expect(DEVELOPED).toEqual({ day: Number(how[1]), night: Number(how[2]) });
			const lamps = await text('people/lamplight.ts');
			const falling = await text('sky/falling.ts');
			for (const [file, joins] of [
				[develop, [...DEVELOP, ...FINISH]],
				[falling, FALLING],
				[lamps, [...SHINE, ...POOL]]
			] as const)
				for (const { from, to } of joins)
					expect(file.includes(from) || file.includes(to) ? '' : from).toBe('');
		}
	],
	[
		'a held exposure keeps the hour, but the eye still opens in a wood',
		() => {
			// By itself the eye gives a picture two stops dark 1.8 times the light. Held, it gave none.
			expect(opened(2, 0)).toBeCloseTo(1.8, 5);
			expect(opened(2, 1)).toBeWithin(1.4, 1.8);
			// A sun in the picture still blinds more than it would the free eye.
			expect(opened(-3, 1)).toBeGreaterThan(opened(-3, 0));
			// What is held is the number itself: twice as much stays twice as much.
			expect(opened(2, 2)).toBeCloseTo(2 * opened(2, 1), 6);
		}
	],
	['while nobody films the lens is not called and copies nothing', loops],
	[
		'the shutter never stays open longer than the picture stands',
		() => {
			expect(openFor(180)).toBeCloseTo(1 / 48, 9);
			expect(openFor(180, 1 / 60)).toBeCloseTo(1 / 120, 9);
			expect(openFor(360, 1 / 60)).toBeLessThanOrEqual(1 / 60 + 1e-9);
			// A page that stutters, and one that is paused, film as the cinema does.
			expect(openFor(180, 1 / 10)).toBeCloseTo(1 / 48, 9);
			expect(openFor(180, 0)).toBeCloseTo(1 / 48, 9);
			const way = (shutter: number, frame?: number) => {
				const { eye, opened: then } = takenAt(ride(shutter), 5, flat, frame)!;
				return eye[0] - then!.eye[0];
			};
			expect(way(180, 1 / 60)).toBeCloseTo((way(180) * 24) / 60, 2);
			expect(way(90)).toBeCloseTo(way(180) / 2, 2);
		}
	],
	[
		'drops on an open lens are soft lights, on a pane in focus they are drops',
		() => {
			const look = (stop: number, pane: number | null, metres: number, far: number) =>
				dropLook({ sharp: { stop, metres, far }, pane, fov: 23 } as Taken);
			// Wide open, the blur is as large as a large drop; nearly shut, it is gone.
			expect(look(1.4, null, 3, 0.04).blur).toBeGreaterThan(0.025);
			expect(look(11, null, 3, 0.001).blur).toBe(0);
			expect(look(1.4, 0.4, 0.4, 0.04).blur).toBeCloseTo(0, 6);
			expect(look(1.4, 0.4, 60, 0.0006).blur).toBeGreaterThan(0.03);
			// Nearer to the pane the same drop is larger.
			expect(look(1.4, 0.2, 0.2, 0.04).scale).toBeCloseTo(2 * look(1.4, 0.4, 0.4, 0.04).scale, 1);
			const out = new Float32Array(4000);
			const count = dropsAt(12, 1, 5, 16 / 9, out);
			expect(count).toBeLessThan(80);
			const drops = Array.from({ length: count }, (_, i) => out.slice(i * WORDS, i * WORDS + 3));
			const sizes = drops.map(([, , r]) => r!).filter((r) => r > 0.004);
			expect(Math.max(...sizes) / Math.min(...sizes)).toBeWithin(4, 12);
			// Some have run into each other.
			const touch = drops.filter(([x, y, r], i) =>
				drops.some((o, j) => j < i && Math.hypot(o[0]! - x!, o[1]! - y!) < (o[2]! + r!) * 0.95)
			);
			expect(touch.length).toBeGreaterThan(3);
		}
	]
];
