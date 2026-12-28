// Many coarse frames make one sharp picture (engine/render/gather). Held against geometry: where a
// point of the city stood in the last picture three.js says by its own arithmetic, and what a pixel
// has seen after a while is counted out.
import { expect, test } from 'bun:test';
import { Matrix3, Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { reedMaterial } from '../engine/lake/shore/reeds';
import { treeMaterial } from '../engine/plants/shade';
import { WEIGHS } from '../engine/render/gather';
import { Back } from '../engine/render/gather/back';
import { allowed, type Colour, joined, split } from '../engine/render/gather/clip';
import { ALONG_GLSL, KEPT_GLSL, STAYS_GLSL } from '../engine/render/gather/gather.glsl';
import { drawn, FLOWS, KINDS, list, listing, Movers, PARTS } from '../engine/render/gather/movers';
import { nudge, ROUND, spotOf, straighten } from '../engine/render/gather/nudge';

const RAD = Math.PI / 180;
/** A camera of the page on an upright phone, somewhere in the city. */
function eye(at: Vector3, yaw: number, pitch: number, fov = 74): PerspectiveCamera {
	const camera = new PerspectiveCamera(fov, 393 / 852, 0.3, 9000);
	camera.position.copy(at);
	camera.rotation.set(pitch, -yaw, 0, 'YXZ');
	camera.updateMatrixWorld();
	return camera;
}

test('after half a round every pixel of the screen has been looked at from close by', () => {
	// Two of the screen's pixels to a drawn one each way, so each is a quarter of it.
	for (let from = 0; from < ROUND; from++) {
		const seen = [0, 0, 0, 0];
		for (let i = 0; i < 16; i++) {
			const [x, y] = spotOf(from + i);
			expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.5);
			seen[(x < 0 ? 0 : 1) + (y < 0 ? 0 : 2)]!++;
		}
		expect(Math.min(...seen)).toBeGreaterThanOrEqual(3);
	}
	// And wherever something lies, some frame of a round looked a sixth of a drawn pixel beside it.
	const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));
	for (let x = -0.45; x < 0.5; x += 0.1)
		for (let y = -0.45; y < 0.5; y += 0.1) {
			const off = Array.from({ length: ROUND }, (_, i) => spotOf(i)).map(([a, b]) =>
				Math.hypot(apart(a, x), apart(b, y))
			);
			expect(Math.min(...off)).toBeLessThan(0.17);
		}
	expect(spotOf(ROUND)).toEqual(spotOf(0));
});

test('a nudge moves the picture by its part of a pixel, and nothing of it stays', () => {
	const camera = eye(new Vector3(120, 2, -340), 0.7, -0.05);
	const [was, back] = [camera.projectionMatrix.clone(), camera.projectionMatrixInverse.clone()];
	const p = new Vector3(3, 1, -20).applyMatrix4(camera.matrixWorld);
	const before = p.clone().project(camera);
	nudge(camera, [0.25, -0.375], 393, 852);
	const after = p.clone().project(camera);
	// What was looked at beside the middle of a pixel is in its middle now: it moved the other way.
	expect(((after.x - before.x) * 393) / 2).toBeCloseTo(0.25, 6);
	expect(((after.y - before.y) * 852) / 2).toBeCloseTo(-0.375, 6);
	straighten(camera);
	expect(camera.projectionMatrix).toEqual(was);
	expect(camera.projectionMatrixInverse).toEqual(back);
});

test('the way back leads to where a point of the city stood in the last picture', () => {
	const at = new Vector3(2310.4, 21.7, -1874.2);
	const steps = [
		[new Vector3(0.023, 0, -0.018), 0, 0, 74],
		[new Vector3(), 0.0349, -0.01, 74],
		[new Vector3(0.4, 0.1, -0.7), -0.05, 0.03, 71]
	] as const;
	for (const [step, turned, raised, fov] of steps) {
		const back = new Back();
		const was = eye(at, 1.1, -0.04);
		const now = eye(at.clone().add(step), 1.1 + turned, -0.04 + raised, fov);
		back.look(was);
		back.look(now);
		expect([back.lost, back.still]).toEqual([false, false]);
		for (const metres of [1, 3, 12, 80, 900, 8000])
			for (const [x, y] of [
				[0, 0],
				[-0.7, 0.6],
				[0.9, -0.9]
			] as const) {
				// Its depth on the picture, as the card keeps it.
				const p = new Vector3(0, 0, -metres).applyMatrix4(now.projectionMatrix);
				const point = new Vector3(x, y, p.z).unproject(now);
				const true_ = point.clone().project(was);
				const [bx, by] = back.from(x, y, p.z * 0.5 + 0.5);
				// To a hundredth of a pixel of the screen.
				expect(Math.abs(bx - true_.x) * 393).toBeLessThan(0.01);
				expect(Math.abs(by - true_.y) * 852).toBeLessThan(0.01);
			}
	}
});

test('it knows when the camera rests, and when it is somewhere else altogether', () => {
	const back = new Back();
	const at = new Vector3(-715, 3, -180);
	back.look(eye(at, 1, 0));
	expect([back.lost, back.still]).toEqual([true, false]);
	back.look(eye(at, 1, 0));
	expect([back.lost, back.still]).toEqual([false, true]);
	back.look(eye(at, 1 + 60 * RAD * 0.1, 0));
	expect([back.lost, back.still]).toEqual([false, false]);
	back.look(eye(new Vector3(-200, 3, 0), 1, 0));
	expect(back.lost).toBe(true);
	back.look(eye(new Vector3(-200, 3, 0), 2.5, 0));
	expect(back.lost).toBe(true);
	back.forget();
	back.look(eye(new Vector3(-200, 3, 0), 2.5, 0));
	expect(back.lost).toBe(true);
});

/** Somebody or something at a place, turned about the upright axis and leaning a little. */
const stands = (x: number, z: number, turned: number, lean = 0) =>
	new Matrix4()
		.makeRotationY(turned)
		.multiply(new Matrix4().makeRotationZ(lean))
		.setPosition(x, 0.4, z);

test('whoever drives by has a way back of their own', () => {
	const back = new Back();
	const [was, now] = [
		eye(new Vector3(812, 2, -96), 0.4, 0),
		eye(new Vector3(812.04, 2, -96), 0.41, 0)
	];
	const [then, is] = [stands(814, -101, 0.3), stands(813.7, -101.2, 0.33, 0.02)];
	const fleet = new Movers();
	listing.on = true;
	const ways: [turn: Matrix3, step: Vector3][] = [];
	for (const [camera, how] of [
		[was, then],
		[now, is]
	] as const) {
		back.look(camera);
		fleet.tell(7, 5, how.elements);
		// This one stands: the ground's own way back is right for it.
		fleet.tell(8, 3, stands(815, -99, 1).elements);
		list((_, a, b) => {
			const way = [new Matrix3(), new Vector3()] as const;
			back.of(a, b, ...way);
			ways.push([...way]);
		});
	}
	listing.on = false;
	expect(ways.length).toBe(1);
	for (const [x, y, z] of [
		[0, 1.1, 0],
		[0.9, 2.2, -1.4],
		[-0.8, 0.3, 2]
	] as const) {
		const seen = new Vector3(x, y, z).applyMatrix4(is).project(now);
		const true_ = new Vector3(x, y, z).applyMatrix4(then).project(was);
		const [bx, by] = back.from(seen.x, seen.y, seen.z * 0.5 + 0.5, ...ways[0]!);
		expect(Math.abs(bx - true_.x) * 393).toBeLessThan(0.01);
		expect(Math.abs(by - true_.y) * 852).toBeLessThan(0.01);
	}
});

test('the nearest get the places, as many as there are', () => {
	const crowd = new Movers();
	listing.on = true;
	const places: number[] = [];
	for (let frame = 0; frame < 2; frame++) {
		for (let id = 0; id < 60; id++)
			crowd.tell(id, 30 - id / 2, stands(id, frame * 0.05, 0).elements);
		list((place) => places.push(place));
	}
	listing.on = false;
	expect(places).toEqual(Array.from({ length: FLOWS - 1 }, (_, i) => i + 1));
	const first = (crowd.uniforms.uMovers!.value as Int32Array)[0]!;
	expect((first - (crowd.uniforms.uKind!.value as number)) / (KINDS * PARTS)).toBe(59);
	list(() => {});
	expect(Math.max(...(crowd.uniforms.uMovers!.value as Int32Array))).toBe(-1);
});

test('a colour that is not here any more is not believed, and one that may be here is kept', () => {
	const close = (a: Colour, b: Colour, off: number) =>
		Math.max(...a.map((v, i) => Math.abs(v - b[i]!))) <= off;
	const wall = ([0.5, 0.52, 0.49, 0.51, 0.505] as const).map(
		(v): Colour => [v, v * 0.95, v * 0.85]
	);
	const [coat, sky]: Colour[] = [
		[0.75, 0.08, 0.1],
		[0.62, 0.75, 0.92]
	];
	expect(close(joined(split(coat!)), coat!, 1e-12)).toBe(true);
	const now = wall.map(split);
	const believed = (old: Colour) => joined(allowed(split(old), now, WEIGHS.BOX));
	// Whoever in a red coat has gone by leaves no more on the wall than its own spots are apart.
	expect(close(believed(coat!), wall[0]!, 0.07)).toBe(true);
	expect(close(believed(sky!), wall[0]!, 0.07)).toBe(true);
	// The wall itself, a grain lighter or darker, stays what it was.
	for (const v of [0.49, 0.515]) {
		const old: Colour = [v, v * 0.95, v * 0.85];
		expect(close(believed(old), old, 1e-9)).toBe(true);
	}
	// Before an edge between wall and sky anything between the two may have been there.
	const edge = [wall[0]!, wall[1]!, sky!, wall[2]!, sky!].map(split);
	const half = split([0.55, 0.6, 0.65]);
	expect(close(allowed(half, edge, WEIGHS.BOX), half, 1e-9)).toBe(true);
});

/** The shader's own lines as a function of ours: they hold nothing but plain numbers. */
function ran<F>(name: string, text: string): F {
	const plain = text
		.replace(/\/\/.*$/gm, '')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(
			/^float (\w+)\(([^)]*)\)/gm,
			(_, it: string, a: string) => `function ${it}(${a.replace(/float |bool /g, '')})`
		)
		.replace(/\bfloat /g, 'let ');
	return new Function(
		...Object.keys(WEIGHS),
		`const { min, max } = Math;
		const mix = (a, b, t) => a + (b - a) * t;
		const smoothstep = (a, b, v) => { const t = min(max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
		${plain}
		return ${name};`
	)(...Object.values(WEIGHS)) as F;
}
const stays = ran<(held: number, gone: number, wire: number, known: number) => number>(
	'stays',
	STAYS_GLSL
);

test('nobody takes the past of whoever moves for that of the wall behind them, nor the other way round', () => {
	const keep = ran<(worth: number, moves: boolean) => number>('keep', KEPT_GLSL);
	const kept = ran<(a: number, moves: boolean) => number>('kept', KEPT_GLSL);
	/** As a picture of eight bits has it, one step off for the dice. */
	const steps = (a: number) => Math.round(a * 255) / 255;
	for (let held = 0; held <= WEIGHS.MOST; held += 0.5) {
		const worth = held / WEIGHS.MOST;
		expect(kept(steps(keep(worth, false)), false)).toBeCloseTo(worth, 2);
		expect(kept(keep(worth, false) + 1 / 255, true)).toBe(0);
		if (held <= WEIGHS.MOVES + 1)
			expect(kept(steps(keep(worth, true)), true)).toBeCloseTo(worth, 2);
		expect(kept(keep(worth, true) - 1 / 255, false)).toBe(0);
	}
});

test('a thin bar stands still while one looks at it, and what somebody leaves behind is dropped', () => {
	/** What it is worth in the end, if only every other frame hits it. */
	const after = (wire: number, known: number) => {
		let held = 0;
		for (let i = 0; i < 60; i++)
			held = Math.min(stays(held, i % 2, wire, known), WEIGHS.MOST) + 0.4;
		return held;
	};
	// Between places that are long known, a bar of a railing gets known as well.
	expect(after(1, 1)).toBeGreaterThan(WEIGHS.KNOWN);
	// Where all around is new too, it may be the trail of somebody.
	expect(after(1, 0)).toBeLessThan(1);
	// And whatever has something else on one of its sides has gone.
	expect(after(0, 1)).toBeLessThan(1);
	expect(stays(12, 0, 0, 1)).toBe(12);
});

test('leaves and reeds that swing before the eye are no wall: they get no long past', () => {
	for (const [name, material] of [
		['tree', treeMaterial({ uOwn: { value: new Vector4() } })],
		['reed', reedMaterial()]
	] as const) {
		const { who } = drawn.get(material) ?? { who: '' };
		// As water has it, whose picture is another one soon; but only as near as one sees them swing.
		expect([name, /^mover = .+ > .+ \? -2 : 0;$/s.test(who)]).toEqual([name, true]);
	}
});

test('a tram at full speed takes along its edges, and not what one sees through its panes', () => {
	const along = ran<(shift: number, spread: number) => number>('along', ALONG_GLSL);
	/** Five pixels around an edge between a roof (1) and a window (0), and the mean of all five. */
	const mean = (...five: number[]) => five.reduce((a, b) => a + b) / 5;
	const edge = mean(1, 1, 1, 0, 0);
	// Looked at a little beside, one of the five falls on the other side.
	expect(along(Math.abs(edge - mean(1, 1, 0, 0, 0)), 1)).toBe(1);
	expect(along(Math.abs(edge - mean(1, 1, 1, 1, 0)), 1)).toBe(1);
	// A head behind glass goes another way than the glass: all five were its hair, or none.
	expect(along(Math.abs(edge - 1), 1)).toBeLessThan(0.3);
	expect(along(Math.abs(edge - 0), 1)).toBe(0);
	// As pale as it may be, and in a plain wall there is nothing to tell apart.
	expect(along(0.006 * edge, 0.01)).toBe(1);
});
