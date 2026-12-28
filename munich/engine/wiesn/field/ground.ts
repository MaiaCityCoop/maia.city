// The ground of the field and of the hill of the Bavaria: one sheet, fine where the slope is and
// wide where the field is level, painted point by point from the picture made in plan.ts.
import {
	BufferAttribute,
	BufferGeometry,
	type DataTexture,
	Mesh,
	type MeshStandardMaterial
} from 'three';
import type { HeightAt } from '../../../city/height';
import { also } from '../../lake/seehaus/skins';
import { material } from '../../materials';
import { made } from '../../render/queue';
import type { Season } from '../../../film/types';
import { fairLight, inFairLight, SHEET } from '../look/light';
import { party } from '../look/skin';
import { onHill, WIESN_SEAM_GLSL, wiesnSeam } from '../seam';
import { offField, STAIRS, toCity } from '../site';
import { GROUND_COLOUR, GROUND_HEAD, GROUND_ROUGH, GROUND_SHINE } from './ground.glsl';

/** Lines of the net: close on the slope, wide apart on the level field. */
function lines(): [number[], number[]] {
	const across: number[] = [];
	for (let a = SHEET.a; a < -120; a += 2.5) across.push(a);
	for (let a = -120; a <= SHEET.a + SHEET.wide; a += 14) across.push(a);
	const along: number[] = [];
	for (let b = SHEET.b; b <= SHEET.b + SHEET.long; b += b >= -140 && b < 140 ? 4 : 10)
		along.push(b);
	return [across, along];
}

/** Rows of the net laid before somebody else has a turn. */
const ROWS = 12;

function* sheeting(height: HeightAt): Generator<void, BufferGeometry> {
	const [across, along] = lines();
	const [w, h] = [across.length, along.length];
	const pos = new Float32Array(w * h * 3);
	const normal = new Float32Array(w * h * 3);
	const index: number[] = [];
	const here = (a: number, b: number) => offField(a, b) < 16 || onHill(a, b, -5);
	for (const [j, b] of along.entries()) {
		if (j % ROWS === ROWS - 1) yield;
		across.forEach((a, i) => {
			const at = j * w + i;
			const [x, z] = toCity(a, b);
			// Under the stairs the ground lies lower, or it would show between the steps.
			const under = Math.abs(b) < 5 && a > STAIRS.from - 1 && a < STAIRS.to + 1 ? 0.7 : 0;
			pos.set([x, height(x, z) - under, z], at * 3);
			const [sx, sz] = [height(x - 1, z) - height(x + 1, z), height(x, z - 1) - height(x, z + 1)];
			const l = Math.hypot(sx, 2, sz);
			normal.set([sx / l, 2 / l, sz / l], at * 3);
			if (!i || !j || !here(a, b)) return;
			index.push(at - w - 1, at - 1, at, at - w - 1, at, at - w);
		});
	}
	yield;
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(pos, 3));
	g.setAttribute('normal', new BufferAttribute(normal, 3));
	g.setIndex(index);
	return g;
}

export const sheet = (height: HeightAt): BufferGeometry => made(sheeting(height));

/** Grass and fallen leaves over the year: colour of the blades, share of the ground with a leaf. */
const YEAR: Record<Season, readonly [number, number, number, number]> = {
	spring: [0.105, 0.16, 0.04, 0.02],
	summer: [0.15, 0.165, 0.055, 0.02],
	autumn: [0.135, 0.15, 0.048, 0.3],
	winter: [0.13, 0.13, 0.065, 0.12]
};
const own = { uYear: { value: [...YEAR.summer] }, uField: { value: null as unknown } };

function skin(): MeshStandardMaterial {
	const m = material('asphalt', {
		...{ colour: 0x8a8782, bumps: 0.7 },
		weather: {
			...{ soak: 0.42, film: 0.24, head: `${WIESN_SEAM_GLSL}${GROUND_HEAD}` },
			...{ colour: GROUND_COLOUR, rough: GROUND_ROUGH }
		}
	});
	const painted = also(m, 'field', (shader) => {
		Object.assign(shader.uniforms, own, wiesnSeam, party, fairLight);
		// After photograph and weather: only then the final colour of the tar is known.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>\n${GROUND_SHINE}`
		);
	});
	return inFairLight(painted);
}

export class Field {
	readonly object: Mesh;
	private constructor(
		net: BufferGeometry,
		private readonly map: DataTexture
	) {
		own.uField.value = map;
		this.object = new Mesh(net, skin());
		this.object.name = 'ground of the field';
		this.object.receiveShadow = true;
		this.object.matrixAutoUpdate = false;
		this.object.frustumCulled = false;
	}

	/** The ground in pieces, for it takes longer than a frame. */
	static *laid(height: HeightAt, map: DataTexture): Generator<void, Field> {
		return new Field(yield* sheeting(height), map);
	}

	update(season: Season): void {
		own.uYear.value = [...YEAR[season]];
	}

	dispose(): void {
		this.object.geometry.dispose();
		(this.object.material as MeshStandardMaterial).dispose();
		this.map.dispose();
	}
}
