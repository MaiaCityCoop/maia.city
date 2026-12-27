// The light's machinery, held against the world outside it: the length a tower's shadow has by
// trigonometry, the size of a pixel on a screen, the houses really standing in the city.
import { expect, test } from 'bun:test';
import {
	type Material,
	MeshStandardMaterial,
	PerspectiveCamera,
	ShaderChunk,
	Vector3,
	type WebGLProgramParametersWithUniforms,
	type WebGLRenderer
} from 'three';
import { CASCADES, horizon, sunFrame } from '../engine/render/cascades';
import { greyOf } from '../engine/render/develop';
import { Plan } from '../engine/render/plan';
import { LEVELS, type Level } from '../engine/render/quality';
import { installSunlight, sunlight } from '../engine/render/sunlight';
import { DAY, sunAt } from '../engine/sun';
import { GpuTimer } from '../engine/render/timer';
import { weathered } from '../engine/surface';
import { place, type View } from '../engine/zoom';
import { ground, outlines } from './read';

const RAD = Math.PI / 180;
const TILE = LEVELS.high.tile;
const height = ground();
const VIEWS: Record<string, View> = {
	marienplatz: { x: 0, z: 30, zoom: 0, yaw: 0, tilt: 0 },
	stachus: { x: -715, z: -180, zoom: 0, yaw: 1.4, tilt: 0.2 },
	roofs: { x: -200, z: 0, zoom: 0.35, yaw: 1, tilt: 0 },
	quarter: { x: 60, z: 245, zoom: 0.6, yaw: 3, tilt: 0 },
	centre: { x: 0, z: 0, zoom: 0.8, yaw: -0.35, tilt: 0 },
	city: { x: 0, z: 0, zoom: 1, yaw: 0.5, tilt: 0 }
};

function stand(view: View) {
	const { eye, look, fov } = place(view, height);
	const camera = new PerspectiveCamera(fov, 16 / 9, 0.3, 9000);
	camera.position.set(...eye);
	camera.lookAt(...look);
	camera.updateMatrixWorld();
	return { camera, above: eye[1] - height(eye[0], eye[2]) };
}
const sun = (hour: number, season: keyof typeof DAY = 'summer') => sunAt(DAY[season], hour);
const planned = (view: View, dir: Vector3, tile = TILE) => {
	const plan = new Plan();
	const { camera, above } = stand(view);
	plan.update(camera, above, 0, dir, tile);
	return { plan, camera, above };
};
/** The map a point of the city is looked up in, as the shader chooses it, or -1. */
function mapOf(plan: Plan, p: Vector3): number {
	const at = new Vector3();
	return plan.cascades.findIndex(({ matrix }) => {
		at.copy(p).applyMatrix4(matrix);
		return Math.max(Math.abs(at.x - 0.5), Math.abs(at.y - 0.5)) < 0.485 && at.z < 1;
	});
}

test('every piece of ground in view lies in a map, and its pixels suit the distance', () => {
	for (const [name, view] of Object.entries(VIEWS)) {
		const { plan, camera, above } = planned(view, new Vector3(...sun(10).dir));
		const ray = new Vector3();
		const floor = camera.position.y - above;
		let ground = 0;
		for (let sx = -1; sx <= 1; sx += 0.25)
			for (let sy = -1; sy <= 1; sy += 0.1) {
				ray.set(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize();
				const away = (floor - camera.position.y) / ray.y;
				if (away < 0 || away > horizon(above)) continue;
				ground++;
				const i = mapOf(plan, ray.multiplyScalar(away).add(camera.position));
				expect(`${name} ${sx} ${sy}: ${i}`).not.toEndWith('-1');
				// Against the size of a screen's pixel there, at 1080p.
				const pixel = (away * 2 * Math.tan((camera.fov / 2) * RAD)) / 1080;
				expect(plan.cascades[i]!.texel).toBeLessThan(Math.max(pixel * 7, 0.05));
			}
		expect(ground).toBeGreaterThan(40);
	}
});

test('at your feet a shadow map has pixels of less than five centimetres', () => {
	const { plan } = planned(VIEWS.marienplatz!, new Vector3(...sun(10).dir));
	expect(plan.cascades[0]!.texel).toBeLessThan(0.05);
	expect(mapOf(plan, new Vector3(0, height(0, 28) ?? 0, 28))).toBe(0);
});

test('the shadow of a tower is as long as its height over the tangent of the sun', () => {
	// The Alte Peter is 91 m high. At noon on 15 July the sun over Munich stands 63.3 degrees high.
	const TALL = 91;
	const noon = sun(13.33);
	expect(Math.abs(noon.altitude - 63.3)).toBeLessThan(0.4);
	for (const [hour, season] of [
		[13.33, 'summer'],
		[8, 'summer'],
		[17, 'autumn'],
		[12, 'winter']
	] as const) {
		const s = sun(hour, season);
		const foot = new Vector3(20, height(20, 120), 120);
		const top = foot.clone().setY(foot.y + TALL);
		const long = TALL / Math.tan(s.altitude * RAD);
		// Azimuth runs clockwise from north; the shadow falls to the other side.
		const end = foot
			.clone()
			.add(new Vector3(-Math.sin(s.azimuth * RAD) * long, 0, Math.cos(s.azimuth * RAD) * long));
		const { plan } = planned(VIEWS.quarter!, new Vector3(...s.dir));
		for (const c of plan.cascades) {
			const a = top.clone().applyMatrix4(c.matrix);
			const b = end.clone().applyMatrix4(c.matrix);
			const pixels = Math.hypot(a.x - b.x, a.y - b.y) * TILE;
			expect(pixels * c.texel).toBeLessThan(0.05);
			// The tower is nearer to the sun by the length of the ray between them, and inside.
			expect((b.z - a.z) * c.deep).toBeCloseTo(Math.hypot(TALL, long), 0);
			const lit = Math.max(Math.abs(b.x - 0.5), Math.abs(b.y - 0.5)) < 0.485;
			if (lit) expect(a.z).toBeGreaterThan(0);
		}
	}
});

test('a house falls on the same pixels of its map however the camera moves or turns', () => {
	const dir = new Vector3(...sun(9).dir);
	const corner = new Vector3(3.21, 12.34, -40.7);
	const inPixels = (view: View, i: number) => {
		const { plan } = planned(view, dir);
		const at = corner.clone().applyMatrix4(plan.cascades[i]!.matrix).multiplyScalar(TILE);
		return [at.x - Math.floor(at.x), at.y - Math.floor(at.y)];
	};
	for (let i = 0; i < CASCADES; i++) {
		const still = inPixels(VIEWS.marienplatz!, i);
		for (let k = 1; k < 9; k++) {
			const moved = { ...VIEWS.marienplatz!, x: k * 0.373, z: 30 - k * 0.0917, yaw: k * 0.7 };
			inPixels(moved, i).forEach((v, n) => {
				const off = Math.abs(v - still[n]!);
				expect(Math.min(off, 1 - off)).toBeLessThan(0.02);
			});
		}
	}
});

test('the shadow maps are seen in a mirror, so the near sides of the houses are drawn', () => {
	const f = { left: new Vector3(), up: new Vector3(), dir: new Vector3() };
	for (const dir of [new Vector3(...sun(9).dir), new Vector3(0, 1, 0)]) {
		sunFrame(dir, f);
		expect(new Vector3().crossVectors(f.left, f.up).dot(f.dir)).toBeCloseTo(-1, 6);
	}
});

test('a walk and a flight through the city draw fewer than 300 shadow calls a frame', () => {
	const { list } = outlines();
	const BLOCK = 512;
	const blocks = new Set(
		list.map(({ ring }) => `${Math.floor(ring[0]![0] / BLOCK)}:${Math.floor(ring[0]![1] / BLOCK)}`)
	);
	expect(blocks.size).toBeGreaterThan(60);
	const middles = [...blocks].map((key) => {
		const [x, z] = key.split(':').map((n) => (Number(n) + 0.5) * BLOCK) as [number, number];
		return new Vector3(x, 10, z);
	});
	const dir = new Vector3(...sun(10).dir);
	const at = new Vector3();
	const cost = (start: View, step: (k: number) => Partial<View>) => {
		const plan = new Plan();
		let calls = 0;
		for (let k = 0; k < 240; k++) {
			const { camera, above } = stand({ ...start, ...step(k) });
			plan.update(camera, above, k ? 1 / 60 : 0, dir, TILE);
			for (const i of plan.due) {
				const c = plan.cascades[i]!;
				const reach = 0.5 + (BLOCK * 0.71) / (2 * c.radius);
				for (const m of middles) {
					at.copy(m).applyMatrix4(c.matrix);
					// Bodies, faces, landmarks and trees: four meshes a block.
					if (Math.abs(at.x - 0.5) < reach && Math.abs(at.y - 0.5) < reach) calls += 4;
				}
			}
		}
		return calls / 240;
	};
	expect(cost(VIEWS.marienplatz!, (k) => ({ x: -k * 0.027 }))).toBeLessThan(300);
	expect(cost(VIEWS.marienplatz!, (k) => ({ yaw: k * 0.026 }))).toBeLessThan(300);
	expect(cost(VIEWS.centre!, (k) => ({ x: k * 5 }))).toBeLessThan(300);
	expect(cost(VIEWS.centre!, (k) => ({ zoom: 0.8 - k * 0.0033 }))).toBeLessThan(300);
});

test('every quality level is cheaper than the one above it, in everything', () => {
	const order = [LEVELS.high, LEVELS.medium, LEVELS.low];
	/** Look-ups in textures per pixel of the full picture: what these steps cost a card. */
	const cost = (l: Level) =>
		l.search + l.taps + (l.slices * l.reaches * 2 + 20 + 16) / 4 + l.mirror / 4 + l.glow * 2;
	for (const [more, less] of [order.slice(0, 2), order.slice(1)] as [Level, Level][]) {
		for (const key of Object.keys(more) as (keyof Level)[])
			expect(less[key]).toBeLessThanOrEqual(more[key]);
		expect(cost(less)).toBeLessThan(cost(more) * 0.8);
		expect(less.tile).toBeLessThan(more.tile);
	}
});

test('every lit material learns of the sun, whether it changes its own shader or not', () => {
	installSunlight();
	expect(ShaderChunk.lights_fragment_begin).toContain('sunReaches(');
	expect(ShaderChunk.shadowmap_pars_fragment).toContain('float sunReaches(');
	const plain = new MeshStandardMaterial();
	const wall = weathered(new MeshStandardMaterial(), { soak: 0.5 });
	const roof = weathered(new MeshStandardMaterial(), { soak: 0.1 });
	for (const material of [plain, wall, roof] as Material[]) {
		const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
		material.onBeforeCompile(
			shader as unknown as WebGLProgramParametersWithUniforms,
			null as unknown as WebGLRenderer
		);
		for (const name of Object.keys(sunlight)) expect(shader.uniforms).toHaveProperty(name);
	}
	const keys = [plain, wall, roof].map((m) => m.customProgramCacheKey());
	expect(new Set(keys).size).toBe(3);
});

/** A card that takes three frames to answer and refuses two questions at once, as real ones do. */
function slowCard(ms: number) {
	type Query = { asked: number; ended: boolean };
	let frame = 0;
	let open: Query | null = null;
	const gl = {
		QUERY_RESULT: 1,
		QUERY_RESULT_AVAILABLE: 2,
		getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
		getParameter: () => false,
		createQuery: (): Query => ({ asked: 0, ended: false }),
		beginQuery: (_: number, q: Query) => {
			if (open) throw new Error('a step was timed inside another one');
			open = Object.assign(q, { asked: frame, ended: false });
		},
		endQuery: () => {
			if (!open) throw new Error('nothing to end');
			open.ended = true;
			open = null;
		},
		getQueryParameter: (q: Query, what: number) => {
			if (!q.ended) throw new Error('asked before the end');
			return what === 2 ? frame - q.asked >= 3 : ms * 1e6;
		}
	};
	return { gl: gl as unknown as WebGL2RenderingContext, next: () => frame++ };
}

test('the timer reads the card later and never waits for it or asks two things at once', () => {
	const card = slowCard(1.5);
	const timer = new GpuTimer(card.gl);
	for (let i = 0; i < 20; i++) {
		timer.collect();
		if (i < 3) expect(timer.total).toBe(0);
		timer.step('shadows');
		timer.step('scene');
		timer.stop();
		card.next();
	}
	expect(timer.ms).toEqual({ shadows: 1.5, scene: 1.5 });
	expect(timer.total).toBe(3);
});

/** Steps of a grey card, one stop apart from half to sixteen times middle grey, as a print of the
 * photographs of these places shows them: black under a tree, white on a sunlit wall. */
test('the film has a black and a white: no grey veil lies over the picture', () => {
	const seen = [-1, 0, 1, 2, 3, 4].map((stop) => 255 * greyOf(0.18 * 2 ** stop));
	const photographs = [38, 89, 155, 213, 244, 254];
	for (const [i, code] of photographs.entries())
		expect(Math.abs(seen[i]! - code)).toBeLessThanOrEqual(3);
	// At night the same film holds what no lamp reaches: the darkest tenth of a street by night is 17
	// to 22 in photographs of it, never black, while a lit wall stays as it was.
	expect(255 * greyOf(0.02, 1)).toBeWithin(8, 24);
	expect(255 * greyOf(0.012, 1)).toBeGreaterThan(4);
	expect(255 * Math.abs(greyOf(0.18, 1) - greyOf(0.18))).toBeLessThan(6);
	expect(255 * greyOf(0)).toBeLessThan(1);
	expect(255 * greyOf(1e6)).toBeLessThanOrEqual(255.5);
});
