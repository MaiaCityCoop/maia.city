// What a wall is laid of: numbers for the houses' one shader. They go in as uniforms, so a new brick
// is on every house at the next frame, with no new program and nothing compiled.
import { Vector4 } from 'three';
import { facesMaterial } from '../../engine/facades/material';
import { grain, signs } from '../../engine/facades/textures';
import { graft, put } from '../shader';
import type { From, Slot } from '../slot';

/** Metres; a brick counts with its joints. */
export type Brick = {
	long: number;
	high: number;
	/** How far each course is shifted, as a share of a brick. */
	lap: number;
	/** Width of the joints that lie and that stand. */
	joints: number[];
	/** Linear colour of the mortar, and what the wall's own colour is multiplied with. */
	mortar: number[];
	tint: number[];
	/** How much the bricks differ from each other. */
	spread: number;
};

const HEAD = 'void bricks(float u, float v)';
/** engine/facades/glsl/wall.ts with its numbers taken out. */
const BRICKS = /* glsl */ `${HEAD} {
	float row = floor(v / uBrick.y);
	float shift = mod(row, 2.0) * uBrick.z * uBrick.x;
	float mortar = max(bars(v, uBrick.y, uJoint.x, fPx.y), bars(u + shift, uBrick.x, uJoint.y, fPx.x));
	float fine = 1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y));
	vec3 d = dice(floor((u + shift) / uBrick.x + 0.5), floor(v / uBrick.y + 0.5), 17.0);
	fTone *= uTint.rgb * (1.0 + (d.x - 0.5) * uBrick.w * fine);
	fTone = mix(fTone, uMortar.rgb, mortar * 0.8);
}`;

export const wall: Slot<Brick> = {
	name: 'facades.wall',
	version: 1,
	says: 'In: sizes in metres and linear colours. Out: joints and tones on every wall of the style brick. The colour of a house comes from the map; `tint` changes all of them alike.',
	own: {
		brick: {
			long: 0.25,
			high: 0.078,
			lap: 0.5,
			joints: [0.012, 0.01],
			mortar: [0.42, 0.39, 0.35],
			tint: [1, 1, 1],
			spread: 0.5
		}
	},
	limits: {
		long: [0.1, 1],
		high: [0.03, 0.5],
		lap: [0, 0.5],
		joints: { list: [0, 0.05], least: 2, most: 2 },
		mortar: { list: [0, 1], least: 3, most: 3 },
		tint: { list: [0.2, 2], least: 3, most: 3 },
		spread: [0, 1]
	}
};

/** Plaster and shop signs. They ask for no plug, so all walls share them. */
function pictures() {
	const [plaster, shops] = [grain(), signs()];
	return {
		plaster,
		shops,
		dispose() {
			for (const picture of [plaster, shops]) picture.dispose();
		}
	};
}

/** Makes the houses' one material, weather included: `from.make(faces)`. */
export async function faces(from: From) {
	const { long, high, lap, spread, joints, mortar, tint } = from.use(wall, 'brick');
	const { plaster, shops } = await from.make(pictures);
	const colour = ([r, g, b]: number[]) => ({ value: new Vector4(r, g, b, 1) });
	const laid = {
		uBrick: { value: new Vector4(long, high, lap, spread) },
		uJoint: { value: new Vector4(joints[0]! / 2, joints[1]! / 2) },
		uMortar: colour(mortar),
		uTint: colour(tint)
	};
	const uniforms = {
		uGrain: { value: plaster },
		uSigns: { value: shops },
		uHour: { value: 12 },
		uBloom: { value: 1 }
	};
	const bricks = `uniform vec4 ${Object.keys(laid).join(', ')};\n${BRICKS}`;
	const change: Parameters<typeof graft>[1] = (shader) => {
		Object.assign(shader.uniforms, laid);
		shader.fragmentShader = put(shader.fragmentShader, HEAD, bricks);
	};
	const material = graft(facesMaterial(uniforms), change, bricks);
	return { material, uniforms, dispose: () => material.dispose() };
}
