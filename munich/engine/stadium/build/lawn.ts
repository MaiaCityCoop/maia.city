// Blades on the pitch round the eye: the city's own grass (engine/meadow), kept short and dense,
// with the pitch's stripes, chalk and worn places on every single blade, in the light of the masts.
// Seen from the stands the ground's own picture (turf.glsl.ts) is all there is.
import { Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { also } from '../../lake/seehaus/skins';
import { bare, buildMeadow, type GreenAt, type Meadow } from '../../meadow';
import type { Frame } from '../../part';
import { LEVEL, PITCH, toStadium } from '../plan/frame';
import { floodlit } from './flood';
import { FED, OVER } from './ground';
import { MARKS } from './turf.glsl';

const { grass, box } = PITCH;
/** Metres round the lawn from which its blades can be seen, and height over it. */
const [ROUND, HIGH] = [45, 4];

const bump = (x: number, z: number, wide: number, deep: number) =>
	Math.max(1 - Math.hypot(x / wide, z / deep), 0);

/** The pitch as the meadow asks for it: where it ends and where boots have worn it. */
export const pitchGreen: GreenAt = (x, z, out) => {
	const [a, b] = toStadium(x, z);
	bare(out);
	out.edge = Math.min(a - grass.minX, grass.maxX - a, b - grass.minZ, grass.maxZ - b);
	if (out.edge < -2) return out;
	const g = PITCH.long / 2 - Math.abs(a);
	const mouth = bump(g - 1.6, b, 3.6, 5.2) * 0.75;
	const keeper = bump(g - 5.2, b, 2.4, 2.8) * 0.45;
	const spots = Math.max(bump(g - PITCH.spot, b, 1, 0.8) * 0.6, bump(a, b, 2.2, 2.2) * 0.45);
	const before = g < box.deep ? 0.08 : 0;
	out.wear = Math.min(Math.max(mouth, keeper, spots) + before, 1);
	return out;
};

const FED_GLSL = `vec3(${FED.map((v) => (v * 0.9).toFixed(3)).join(', ')})`;
/** Stripes and chalk of the pitch on whatever grows there. */
function marked(m: MeshStandardMaterial): void {
	floodlit(
		also(m, 'pitch', (shader) => {
			shader.fragmentShader = shader.fragmentShader
				.replace('void main() {', `${MARKS}\nvoid main() {`)
				.replace(
					'diffuseColor.rgb = (bladeLeaf + bladeThrough) * 0.62 * vDeep.y;',
					`vec3 spot_ = toStadium(vCity);
					float laid_ = mownAt(spot_.x, 0.0) * 0.16 * mownWay(vCity);
					bladeLeaf *= ${FED_GLSL} * (1.0 + laid_);
					bladeThrough *= ${FED_GLSL} * (1.0 + laid_);
					// A dry blade among green ones would glitter from ten metres on.
					bladeLeaf = min(bladeLeaf, vec3(0.2, 0.31, 0.1));
					bladeThrough = min(bladeThrough, vec3(0.17, 0.3, 0.07));
					float chalk_ = smoothstep(0.075, 0.045, lineAway(spot_.xz)) * 0.8;
					bladeLeaf = mix(bladeLeaf, vec3(0.74, 0.76, 0.72), chalk_);
					bladeThrough = mix(bladeThrough, vec3(0.2), chalk_);
					diffuseColor.rgb = (bladeLeaf + bladeThrough) * 0.62 * vDeep.y;`
				);
		})
	);
}

export class Lawn {
	readonly object: Object3D;
	private readonly meadow: Meadow;
	private readonly seen = new WeakSet<MeshStandardMaterial>();

	constructor() {
		this.meadow = buildMeadow({ green: pitchGreen, height: () => LEVEL + OVER });
		this.object = this.meadow.object;
		this.object.name = 'blades of the pitch';
		// Nobody lets daisies grow here.
		const [, flowers] = this.object.children;
		if (flowers) this.object.remove(flowers);
	}

	/** Blades live in the city's metres; `x`, `y`, `z` is the eye in the stadium's. */
	update(frame: Frame, x: number, y: number, z: number): void {
		const off = Math.hypot(
			Math.max(grass.minX - x, x - grass.maxX, 0),
			Math.max(grass.minZ - z, z - grass.maxZ, 0)
		);
		this.object.visible = off < ROUND && y < HIGH;
		if (!this.object.visible) return;
		this.meadow.update(frame);
		this.object.traverse((o) => {
			const m = o instanceof Mesh ? (o.material as MeshStandardMaterial) : null;
			if (!m || this.seen.has(m)) return;
			this.seen.add(m);
			marked(m);
		});
	}

	dispose(): void {
		this.meadow.dispose();
	}
}
