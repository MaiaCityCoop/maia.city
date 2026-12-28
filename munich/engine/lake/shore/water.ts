// The lake's surface: one level plane, cut out by the bank itself. It mirrors what stands around
// it, takes the breeze, the wakes and the leaves, and lets the bed shine through where it is
// shallow. It is laid over the finished bed, so whatever stands in the water shows through too.
import {
	Box3,
	CustomBlending,
	Frustum,
	type Material,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	OneFactor,
	OneMinusSrcAlphaFactor,
	PlaneGeometry,
	Vector3,
	Vector4,
	type WebGLRenderer
} from 'three';
import type { Season } from '../../../film/types';
import type { Air, Frame, Part } from '../../part';
import { flows } from '../../render/gather/movers';
import type { Light } from '../../sky/light';
import { weathered } from '../../surface';
import { awayFrom } from '../nearby';
import type { LakeKit } from '../parts';
import { BOX, LEVEL } from '../place';
import { LakeMirror } from './mirror';
import { SkyRound } from './skyround';
import { slopeTexture } from './slopes';
import { SOUND, WATER_COLOUR, WATER_HEAD, WATER_LIGHT, WATER_ROUGH } from './water.glsl';
import { gatherWakes, wakes } from './wakes';

/** What lies on the water: leaves, pollen; and the leaves' colour. */
const ADRIFT: Record<Season, [leaves: number, pollen: number, tone: [number, number, number]]> = {
	spring: [0.015, 0.5, [0.3, 0.27, 0.16]],
	summer: [0.012, 0.12, [0.26, 0.25, 0.09]],
	autumn: [0.42, 0.05, [0.42, 0.24, 0.06]],
	winter: [0.1, 0, [0.14, 0.09, 0.05]]
};

/** Share of the lake under its first ice: none in rain, a rim after a clear winter night. */
export function iceOf({
	season,
	hour,
	rain,
	cover
}: Pick<Air, 'season' | 'hour' | 'rain' | 'cover'>) {
	if (season !== 'winter' || rain > 0) return 0;
	const cold = 0.5 + 0.5 * Math.cos(((hour - 7) / 12) * Math.PI);
	return (0.3 + 0.34 * cold) * (1 - 0.35 * cover);
}

export const water = {
	uIce: { value: 0 },
	uRain: { value: 0 },
	uAdrift: { value: new Vector4() },
	uAdriftTone: { value: new Vector3() }
};

function waterMaterial(uniforms: Record<string, { value: unknown }>): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.1 });
	const w = { soak: 0, film: 0.1, snow: false, head: WATER_HEAD, colour: WATER_COLOUR };
	weathered(material, { ...w, rough: WATER_ROUGH });
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer: WebGLRenderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		const after = (chunk: string, code: string) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				`#include <${chunk}>`,
				`#include <${chunk}>\n${code}`
			);
		};
		after('normal_fragment_maps', 'normal = normalize((viewMatrix * vec4(lakeUp, 0.0)).xyz);');
		after('aomap_fragment', WATER_LIGHT);
		// Laid over the bed: its own light in full, and of the bed what it does not cover.
		after('opaque_fragment', `${SOUND}\ngl_FragColor.a = lakeCover;`);
	};
	material.customProgramCacheKey = () => 'lake-water';
	// Drawn after everything solid, and yet part of the depth: haze and shade end at the surface.
	material.transparent = true;
	material.depthWrite = true;
	material.blending = CustomBlending;
	material.blendSrc = OneFactor;
	material.blendDst = OneMinusSrcAlphaFactor;
	flows(material);
	return material;
}

/** Metres from the lake at which its mirror need not be drawn anew for every picture. */
const WIDE_OFF = 900;
/** Behind houses and woods nobody sees it who is farther off than this and lower than that. */
const HIDDEN = { far: 650, low: 45 };

/** Whether the lake can be in the picture at all. Its mirror is the whole scene once more. */
class Sight {
	private readonly box = new Box3(
		new Vector3(BOX.minX, LEVEL - 0.5, BOX.minZ),
		new Vector3(BOX.maxX, LEVEL + 0.5, BOX.maxZ)
	);
	private readonly view = new Frustum();
	private readonly lens = new Matrix4();

	/** Metres to the lake, or Infinity while nobody can see it. */
	of({ camera, above }: Frame): number {
		const far = awayFrom(camera.position);
		if (far > HIDDEN.far && above < HIDDEN.low) return Infinity;
		camera.updateMatrixWorld();
		this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		return this.view.setFromProjectionMatrix(this.lens).intersectsBox(this.box) ? far : Infinity;
	}
}

export function buildWater({ plan, renderer, scene }: LakeKit): Part {
	const slopes = slopeTexture();
	const round = new SkyRound();
	const mirror = new LakeMirror(renderer, scene, round);
	const plane = new PlaneGeometry(BOX.maxX - BOX.minX, BOX.maxZ - BOX.minZ);
	plane.rotateX(-Math.PI / 2);
	const uniforms = { ...plan.uniforms, ...mirror.uniforms, ...wakes, ...water };
	const material = waterMaterial({ ...uniforms, tSlopes: { value: slopes } });
	const mesh = new Mesh(plane, material);
	mesh.position.set((BOX.minX + BOX.maxX) / 2, LEVEL, (BOX.minZ + BOX.maxZ) / 2);
	mesh.name = 'water';
	mesh.receiveShadow = true;
	// Before other glass and foliage that is mixed in: they stand in front of it.
	mesh.renderOrder = -1;
	const light = scene.userData.light as Light;
	const lit = new Vector4();
	const heaven = () => scene.children.filter((o) => o.name === 'weather' || o === light.heaven);
	let hide: ReturnType<typeof heaven> | null = null;
	const sight = new Sight();
	let late = 0;
	return {
		layer: 'map',
		object: mesh,
		update(frame: Frame) {
			const { camera, air, sun, dt } = frame;
			const far = sight.of(frame);
			mesh.visible = far < Infinity;
			if (!mesh.visible) return;
			gatherWakes(camera.position.x, camera.position.z);
			const [leaves, pollen, tone] = ADRIFT[air.season];
			water.uAdrift.value.set(leaves, pollen, 0, 0);
			water.uAdriftTone.value.set(...tone);
			water.uIce.value = iceOf(air);
			water.uRain.value = Math.min(air.rain, 1);
			const same = Math.abs(lit.x - sun.altitude) < 0.3 && Math.abs(lit.y - air.cover) < 0.02;
			if (!same) lit.set(sun.altitude, air.cover, 0, 0);
			round.update(renderer, dt === 0 || !same);
			hide ??= [...heaven(), mesh];
			// From a tower's height a mirror two pictures old is still true.
			if (far > WIDE_OFF && dt > 0 && ++late % 3) return;
			mirror.render(frame, hide);
		},
		dispose() {
			plane.dispose();
			(material as Material).dispose();
			slopes.dispose();
			round.dispose();
			mirror.dispose();
		}
	};
}
