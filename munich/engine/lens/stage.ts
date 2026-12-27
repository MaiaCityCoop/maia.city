// The page behind engine/lens/look.ts: the real city with the film camera joined to it, and one door
// to take a second of a shot with the camera or without it, from the same place.
import type { Mesh, ShaderMaterial } from 'three';
import { type Ground, takenAt, type Taking } from '../../film/lens';
import { hourAt } from '../../film/path';
import { City, type Files } from '../city';
import type { Falling } from '../sky/falling';
import { hold, Lens } from '.';
import { later } from './falls';
import { DEVELOP, exposed, FALLING, FINISH, type Join, join, POOL, SHINE } from './joins';

const canvas = document.querySelector('canvas')!;
const city = new City(canvas);
const lens = new Lens();

/** Joins a material that does not know the camera yet; `reads` is a uniform it has once it does. */
function once(material: ShaderMaterial, joins: readonly Join[], reads: string): void {
	if (!(reads in material.uniforms)) join(material, joins);
}

/** The lines the engine still lacks, laid in here exactly as they would stand there. */
function joined(): void {
	const { develop, passes } = city.pipeline as unknown as {
		develop: { film: ShaderMaterial; finish: ShaderMaterial };
		passes: { falling?: Falling; material?: ShaderMaterial }[];
	};
	once(develop.film, DEVELOP, 'uGraded');
	once(develop.finish, FINISH, 'uGrain');
	for (const pass of passes) {
		if (pass.material?.vertexShader.includes('flat varying vec4 vLamp;'))
			once(pass.material, POOL, 'uDimmed');
		if (!pass.falling) continue;
		const { falling } = pass;
		once((falling as unknown as { material: ShaderMaterial }).material, FALLING, 'uOpen');
		const draw = falling.draw.bind(falling);
		const own = { draw };
		falling.draw = (...how) => {
			// The sky asks whether the lens draws its rain; the lens comes back for it here.
			if (!later(own)) draw(...how);
		};
	}
	city.scene.traverse((object) => {
		const material = (object as Mesh).material as ShaderMaterial | undefined;
		// Cars and boats draw their shine by the same trick; only the street lamps' own takes the join.
		const shader = material?.vertexShader;
		if (material && shader && SHINE.every(({ from }) => shader.includes(from)))
			once(material, SHINE, 'uDimmed');
	});
}

/** The exposure at another second of the shot, for one that keeps it. */
function kept(shot: Taking, held: number): number {
	city.set(shot.world, hourAt(shot, held));
	return exposed(city.renderer.toneMappingExposure, city.air.night);
}

/** Without the camera the picture has the same place and the same angle, and nothing else of it. */
function aim(shot: Taking, second: number, filmed: boolean): void {
	const ground: Ground = { height: (x, z, over) => city.height(x, z, over) };
	const taken = takenAt(shot, second, ground)!;
	const exposure = filmed && taken.held !== null ? kept(shot, taken.held) : 0;
	city.set(shot.world, hourAt(shot, second));
	hold(filmed ? taken : null, exposure);
	city.stand(taken);
	if (filmed) city.camera.rotateZ(taken.roll);
	city.light.follow(city.camera, city.camera.position);
}

/** One number for all pixels of the picture just drawn, and how much of it is light or dark. */
function print() {
	const gl = city.renderer.getContext();
	const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
	const pixels = new Uint8Array(w * h * 4);
	gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
	let [sum, light, burnt, black] = [7, 0, 0, 0];
	for (const p of pixels) sum = (Math.imul(sum, 31) + p) >>> 0;
	for (let i = 0; i < pixels.length; i += 4) {
		const y = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
		light += y;
		if (y > 250) burnt++;
		if (y < 0.02 * 255) black++;
	}
	const share = (n: number) => Math.round((n / w / h) * 1000) / 1000;
	return { print: sum, light: share(light / 255), burnt: share(burnt), black: share(black) };
}

export const lensStage = {
	async open(files: Files, width: number, height: number) {
		city.size(width, height);
		await city.open(files);
		if (!city.pipeline.passes.some((pass) => pass instanceof Lens)) city.pipeline.join(lens);
		joined();
	},
	/** `time` is the city's second, `second` the shot's; the last of a few frames is the picture. */
	take(shot: Taking, second: number, time: number, filmed: boolean) {
		city.show(shot.layers);
		aim(shot, second, filmed);
		const start = performance.now();
		for (let i = 2; i >= 0; i--) city.draw(time - i / 30, 1 / 30);
		const seen = print();
		return { ...seen, ms: Math.round(performance.now() - start) };
	}
};
(globalThis as unknown as { lens: typeof lensStage }).lens = lensStage;
