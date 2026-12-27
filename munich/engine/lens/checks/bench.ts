// The page behind checks/pictures.ts: the lens on small pictures that are known to the last pixel
// (one lamp, one line, one broken pixel, rain before nothing), read back as numbers.
import {
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	NearestFilter,
	PerspectiveCamera,
	RGBAFormat,
	Scene,
	type ShaderMaterial,
	type Texture,
	WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Stand, Taken } from '../../../film/lens';
import type { Air, Frame } from '../../part';
import { halos, LampLight } from '../../people/lamplight';
import type { Things } from '../../people/things';
import { paint, picture, step } from '../../render/quad';
import { Falling } from '../../sky/falling';
import { sky, view } from '../../sky/uniforms';
import { shared } from '../../surface';
import { hold, Lens } from '..';
import { later } from '../falls';
import { FALLING, join, POOL, SHINE } from '../joins';
import { type Ball, NOTHING } from '../lights';

type RGB = [number, number, number];
type Pt = [number, number];
type Field = {
	wide: number;
	high: number;
	light(x: number, y: number): RGB;
	metres(x: number, y: number): number;
};

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')! });
const [NEAR, END] = [0.3, 9000];
const AHEAD: Stand = { eye: [0, 2, 0], look: [0, 2, -10], fov: 30, roll: 0 };
/** The angle of 85 mm, for the rain. */
const LONG = 16.1;
const PLAIN: Taken = {
	...AHEAD,
	...{ second: 1, seed: 5, opened: null, along: null, sharp: null, stops: 0, held: null },
	...{ colour: null, drops: 0, pane: null, mist: 0, scratch: null, lights: NOTHING }
};

function texture(wide: number, high: number, at: (x: number, y: number) => RGB): DataTexture {
	const data = new Uint16Array(wide * high * 4);
	for (let y = 0; y < high; y++)
		for (let x = 0; x < wide; x++) {
			const half = at(x, y).map((v) => DataUtils.toHalfFloat(v));
			data.set([...half, DataUtils.toHalfFloat(1)], (y * wide + x) * 4);
		}
	const made = new DataTexture(data, wide, high, RGBAFormat, HalfFloatType);
	made.minFilter = made.magFilter = LinearFilter;
	made.needsUpdate = true;
	return made;
}

/** A lone wall under an open sky: the lit picture, its depth, and that nothing hides the sky. */
function drawn({ wide, high, light, metres }: Field) {
	const depth = texture(wide, high, (x, y) => {
		const m = metres(x, y);
		return [m >= END ? 1 : (END - (NEAR * END) / m) / (END - NEAR), 0, 0];
	});
	depth.minFilter = depth.magFilter = NearestFilter;
	const seen = texture(1, 1, () => [1, 1, 1]);
	return { colour: texture(wide, high, light), depth, seen };
}

const frameOf = ({ wide, high }: Field, rain = 0): Frame => {
	const camera = new PerspectiveCamera(rain ? LONG : AHEAD.fov, wide / high, NEAR, END);
	camera.position.set(...AHEAD.eye);
	camera.lookAt(...AHEAD.look);
	camera.updateMatrixWorld();
	const air = { rain, snowfall: 0, wind: 0, windTo: [0, 0], night: 1, cover: 1, fog: 0 };
	return { camera, time: 4, quality: 'high', air: air as unknown as Air } as unknown as Frame;
};

function read(from: WebGLRenderTarget): Float32Array {
	const { width, height } = from;
	const raw = new Uint16Array(width * height * 4);
	renderer.readRenderTargetPixels(from, 0, 0, width, height, raw);
	return Float32Array.from(raw, (v) => DataUtils.fromHalfFloat(v));
}

/** Brightness of each pixel after the lens; `rain` is drawn as the sky draws it. */
function through(field: Field, own: Partial<Taken>, rain?: { falling: Falling; late: boolean }) {
	const lens = new Lens();
	const to = picture();
	const { wide, high } = field;
	renderer.setSize(wide, high, false);
	to.setSize(wide, high);
	lens.size(wide, high);
	hold({ ...PLAIN, ...own });
	const frame = frameOf(field, rain ? 0.6 : 0);
	const from: { colour: Texture; depth: Texture; seen: Texture } = drawn(field);
	if (rain) {
		const wet = picture();
		wet.setSize(wide, high);
		paint(renderer, laid(from.colour), wet);
		if (!rain.late || !later(rain.falling)) rain.falling.draw(renderer, frame, from.depth);
		from.colour = wet.texture;
	}
	lens.render(renderer, from, to, frame);
	hold(null);
	return read(to);
}

const copy = step(
	'uniform sampler2D tFrom; void main() { gl_FragColor = textureLod(tFrom, vUv, 0.0); }',
	{ tFrom: { value: null as Texture | null } }
);
function laid(from: Texture) {
	copy.uniforms.tFrom!.value = from;
	return copy;
}

const sharpAt = (metres: number, far: number, stop = 1.4) => ({ sharp: { metres, far, stop } });

/**
 * Rain before a grey as light as the sky: the share of pixels that stand out by so much against
 * both that are so many pixels beside them.
 */
function rained(late: boolean, grey: number, [metres, far]: Pt, [by, beside]: Pt): number {
	const field: Field = {
		...{ wide: 480, high: 270, metres: () => END },
		light: () => [grey, grey, grey]
	};
	sky.uGrey.value.setScalar(grey || 0.2);
	sky.uEye.value.set(...AHEAD.eye);
	sky.uScreen.value.set(field.wide, field.high);
	view.uFar.value.set(NEAR, END);
	const falling = new Falling();
	join((falling as unknown as { material: ShaderMaterial }).material, FALLING);
	const seen = through(field, sharpAt(metres, far), { falling, late });
	let out = 0;
	for (let i = beside * 4; i < seen.length - beside * 4; i += 4)
		if (seen[i]! - Math.max(seen[i - beside * 4]!, seen[i + beside * 4]!) > by) out++;
	return out / (seen.length / 4);
}

/** A street lamp ten metres ahead: the light of its own shine, and of its pool on a wall behind. */
function shone(own: Partial<Taken>): { shine: number; pool: number } {
	const [wide, high] = [96, 54];
	const lamp = { list: [{ x: 0, z: -10, heading: 0, kind: 'candelabra', extra: 0 }] };
	const things = { ...lamp, rows: new Float32Array([0, -2, -10, 0]) } as unknown as Things;
	const wall: Field = { wide, high, light: () => [0.05, 0.05, 0.05], metres: () => 14 };
	const frame = frameOf(wall);
	shared.uNight.value = 1;
	hold({ ...PLAIN, ...own });
	const mesh = halos(things);
	join(mesh.material as ShaderMaterial, SHINE);
	const scene = new Scene();
	scene.add(mesh);
	const to = picture();
	to.setSize(wide, high);
	renderer.setRenderTarget(to);
	renderer.clear();
	renderer.render(scene, frame.camera);
	const light = () => read(to).reduce((n, v, i) => (i % 4 ? n : n + v), 0);
	const shine = light();
	const pools = new LampLight(things, () => true);
	join((pools as unknown as { material: ShaderMaterial }).material, POOL);
	pools.size(wide, high);
	pools.render(renderer, drawn(wall), to, frame);
	const pool = light() - 0.05 * wide * high;
	hold(null);
	return { shine, pool };
}

export const bench = {
	/** A round lamp before the dark; back come a row and the area above half its brightness. */
	lamp(radius: number, x: number, y: number, blur: number) {
		const [wide, high] = [300, 682];
		const field: Field = {
			...{ wide, high, metres: () => 400 },
			light: (px, py) =>
				Math.hypot(px + 0.5 - x, py + 0.5 - y) < radius ? [60, 50, 30] : [0, 0, 0]
		};
		const seen = through(field, sharpAt(2, blur / high));
		const at = (px: number, py: number) => seen[(Math.round(py) * wide + Math.round(px)) * 4]!;
		let middle = 0;
		for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) middle += at(x + i, y + j) / 81;
		let area = 0;
		for (let i = 0; i < seen.length; i += 4) if (seen[i]! > middle / 2) area++;
		return { area, middle };
	},
	/** An upright line before the camera as it goes sideways: every tenth row of what it becomes. */
	line(metres: number) {
		const field: Field = {
			...{ wide: 256, high: 144, metres: () => 10 },
			light: (x) => (x === 128 ? [8, 8, 8] : [0, 0, 0])
		};
		const seen = through(field, {
			opened: { ...AHEAD, eye: [metres, 2, 0], look: [metres, 2, -10] }
		});
		return Array.from({ length: 12 }, (_, row) =>
			Array.from({ length: 256 }, (_, x) => seen[((row + 60) * 256 + x) * 4]!)
		);
	},
	/** A grey picture with a pixel that is no number and one that is endless: what else is lost. */
	broken() {
		const field: Field = {
			...{ wide: 64, high: 64, metres: () => 30 },
			light: (x, y) =>
				x === 32 && y === 30
					? [NaN, NaN, NaN]
					: x === 9 && y === 50
						? [Infinity, 1, 1]
						: [0.5, 0.5, 0.5]
		};
		const seen = through(field, {
			...sharpAt(2, 0.04),
			...{ opened: { ...AHEAD, eye: [0.2, 2, 0], look: [0.2, 2, -10] }, drops: 1, mist: 1 },
			colour: { halation: 1 }
		});
		let [lost, least] = [0, Infinity];
		for (const v of seen) {
			if (!Number.isFinite(v)) lost++;
			else least = Math.min(least, v);
		}
		return { lost, least };
	},
	/** Before the night, and before a sky of its own grey: a street in focus near by and far off. */
	rain: () => ({
		early: rained(false, 0, [2.4, 0.055], [0.01, 4]),
		late: rained(true, 0, [2.4, 0.055], [0.01, 4]),
		near: rained(true, 0.05, [3.4, 0.0385], [0.015, 4]),
		distant: rained(true, 0.05, [120, 0.00106], [0.005, 6])
	}),
	/** The same lamp as the city has it, out of focus, and turned off by a shot. */
	shine() {
		const ball: Ball = { x: 0, y: 2, z: -10, within: 4, much: 0, kind: 'lamp' };
		return {
			plain: shone({}),
			focused: shone(sharpAt(10, 0.04)),
			blurred: shone(sharpAt(2, 0.04)),
			off: shone({ lights: { ...NOTHING, balls: [ball] } })
		};
	}
};
(globalThis as unknown as { bench: typeof bench }).bench = bench;
