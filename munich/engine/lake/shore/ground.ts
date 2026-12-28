// The ground around the lake and its bed under the water, as one surface, and beyond it plain
// meadow as far as the woods reach.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	Mesh,
	MeshStandardMaterial,
	type WebGLRenderer
} from 'three';
import type { Season } from '../../../film/types';
import { loadPhotos, PHOTO_GLSL, photos } from '../../materials';
import { buildMeadow, type GreenAt, type Meadow } from '../../meadow';
import type { Tells } from '../../meadow/field';
import { withMap } from '../../meadow/lake';
import type { HeightAt } from '../../../city/height';
import type { Frame, Part } from '../../part';
import { made, pause } from '../../render/queue';
import { weathered } from '../../surface';
import type { LakeKit } from '../parts';
import { BOX, LEVEL } from '../place';
import { inLake, lakeOnly } from '../seam';
import { settle } from '../seehaus/trodden';
import { greenOf } from './green';
import { GROUND_COLOUR, GROUND_HEAD, GROUND_NORMAL, GROUND_ROUGH } from './ground.glsl';
import { layGround, meshHeight } from './mesh';
import { groundMesh } from './packed';
import { slopeTexture } from './slopes';
import { SOUND } from './water.glsl';

/** Share of the ground under fallen leaves, and their colour. */
const FALLEN: Record<Season, [much: number, tone: number]> = {
	spring: [0.05, 0x6b5537],
	summer: [0.08, 0x75603a],
	autumn: [0.6, 0xa8752f],
	winter: [0.24, 0x5c472e]
};

const wear = { uStrewn: { value: 0 }, uStrewnTone: { value: new Color() } };

export function dressGround(season: Season): void {
	const [much, tone] = FALLEN[season];
	wear.uStrewn.value = much;
	wear.uStrewnTone.value.set(tone);
}

function groundMaterial(uniforms: Record<string, { value: unknown }>): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.95 });
	weathered(material, {
		...{ soak: 0.42, film: 0.45, head: GROUND_HEAD, colour: GROUND_COLOUR, rough: GROUND_ROUGH }
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer: WebGLRenderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, photos, wear, uniforms);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>\n${GROUND_NORMAL}`
			)
			.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${SOUND}`);
	};
	material.customProgramCacheKey = () => 'lake-ground';
	return material;
}

/** The lawn brings the photographs' GLSL along, as this ground does; a shader wants it once. */
function once(material: MeshStandardMaterial): MeshStandardMaterial {
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer: WebGLRenderer) => {
		inner.call(material, shader, renderer);
		const text = shader.fragmentShader;
		const second = text.indexOf(PHOTO_GLSL, text.indexOf(PHOTO_GLSL) + 1);
		if (second > 0)
			shader.fragmentShader = text.slice(0, second) + text.slice(second + PHOTO_GLSL.length);
	};
	return material;
}

/** Meadow between the box and the far woods: a wide frame around the ground, rising as it does. */
function beyond(height: LakeKit['height']): BufferGeometry {
	const [xs, zs] = [
		[-1400, -500, -160, 0, ...inner(BOX.minX, BOX.maxX), 160, 500, 1400],
		[-1400, -500, -160, 0, ...inner(BOX.minZ, BOX.maxZ), 160, 500, 1400]
	].map((list, k) => {
		const [low, high] = k ? [BOX.minZ, BOX.maxZ] : [BOX.minX, BOX.maxX];
		return list.map((v, i) => (i < 4 ? low + v : i >= list.length - 3 ? high + v : v));
	}) as [number[], number[]];
	const at: number[] = [];
	const index: number[] = [];
	const nx = xs.length;
	zs.forEach((z, j) =>
		xs.forEach((x, i) => {
			const [cx, cz] = [
				Math.min(Math.max(x, BOX.minX), BOX.maxX),
				Math.min(Math.max(z, BOX.minZ), BOX.maxZ)
			];
			at.push(x, Math.max(height(cx, cz), LEVEL + 0.4) - 0.05, z);
			const inside = x > BOX.minX && x <= BOX.maxX && z > BOX.minZ && z <= BOX.maxZ;
			if (!i || !j || inside) return;
			const k = j * nx + i;
			index.push(k - nx - 1, k - 1, k - nx, k - nx, k - 1, k);
		})
	);
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	return geometry;
}
function inner(low: number, high: number): number[] {
	const out: number[] = [];
	for (let v = low + 32; v <= high; v += 32) out.push(v);
	return out;
}

/** Alone, the lake lies in an endless meadow; in the city other ground begins at its rim. */
const lawnOf = (green: GreenAt, height: HeightAt, inCity?: boolean): Meadow =>
	buildMeadow({ green: inCity ? lakeOnly(green) : green, height });

const hosted = ({ eye, meadow }: Coming, green: GreenAt, height: HeightAt) =>
	meadow.hosts({ box: BOX, holds: inLake, green, height }, eye.x, eye.z);

export const buildGround = (kit: LakeKit): Part => made(ground(kit));

/** Somebody comes to the lake: where they stand, and the city's meadow, in which its lawn lies then. */
export type Coming = { eye: { x: number; z: number }; meadow: Meadow };
/** The ground says when the lake is there, and the city's meadow lays the lawn on it from then on. */
export type Ground = Part & { there?: Tells };

/** The same in pieces, for a city whose picture goes on meanwhile. */
export function* ground(
	{ height, plan, renderer, inCity }: LakeKit,
	coming?: Coming
): Generator<void, Ground> {
	const object = new Group();
	object.name = 'map';
	const slopes = yield* pause(slopeTexture());
	const green = withMap(greenOf(plan), plan);
	const level = yield* pause(meshHeight(plan, height));
	const own = coming ? undefined : yield* pause(lawnOf(green, level, inCity));
	const meadow = (own ?? coming?.meadow)!;
	const there = coming && (yield* hosted(coming, green, level));
	// A mirror of water never shows single blades.
	meadow.object.userData.unmirrored = true;
	const bare = groundMaterial({ ...plan.uniforms, tSlopes: { value: slopes } });
	const material = once(meadow.onGreen(bare, 'lakeGreen'));
	const pieces: Mesh[] = [];
	yield* layGround(plan, height, (piece) => {
		settle(piece.position);
		pieces.push(groundMesh(piece, material));
	});
	if (!inCity) {
		const wide = new Mesh(beyond(height), material);
		wide.receiveShadow = true;
		pieces.push(wide);
	}
	object.add(...pieces);
	if (own) object.add(own.object);
	void loadPhotos(renderer);
	let worn: Season | null = null;
	return {
		layer: 'map',
		object,
		there,
		update(frame: Frame) {
			if (worn !== frame.air.season) dressGround((worn = frame.air.season));
			own?.update(frame);
		},
		dispose() {
			for (const { geometry } of pieces) geometry.dispose();
			own?.dispose();
			material.dispose();
			slopes.dispose();
		}
	};
}
