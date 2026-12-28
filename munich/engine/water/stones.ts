// Stones, driftwood, roots, long grass and willow scrub along the water. Only what is near the eye
// is drawn, each kind as one draw call; what lies where is told by the bake and by strewn.ts.
import {
	type BufferAttribute,
	type BufferGeometry,
	Color,
	DynamicDrawUsage,
	Group,
	IcosahedronGeometry,
	InstancedBufferAttribute,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underSky } from '../meadow/light';
import { YEAR } from '../meadow/seasons';
import type { Air, Frame, Quality } from '../part';
import { weathered } from '../surface';
import { PROPS, type PropKind } from './file';
import { dice } from './pictures';
import { scrub, tuft, WILLOW, willow } from './scrub';
import type { Sheet } from './sheet';
import { chance, type Kind, REACH, stoneOf, strew, type Strewn, type Thing } from './strewn';
import { driftwood, roots } from './wood';

/** Metres the eye moves before everything is chosen anew. */
const MOVE = 5;

export type Prop = { kind: PropKind; x: number; z: number; size: number; y: number };

/** Every stone, trunk and willow the bake has set, on the bed or the gravel where it lies. */
export function propsOn(sheet: Sheet): Prop[] {
	const flat = sheet.arrays.props as Float32Array;
	const out: Prop[] = [];
	for (let i = 0; i < flat.length; i += 4) {
		const [kind, x, z, size] = [PROPS[flat[i]!]!, flat[i + 1]!, flat[i + 2]!, flat[i + 3]!];
		if (!sheet.read(x, z) || sheet.here.edge < 0.4) continue;
		// The shore has its own shape since the bake: a bush does not stand in the water.
		if (kind === 'willow' && sheet.here.bed < 0.12) continue;
		out.push({ kind, x, z, size, y: sheet.here.level + sheet.here.bed });
	}
	return out;
}

/** How crisp the edges of a stone are; the river has worn all of them a little. */
const SHARP = 26;

/** A block of limestone: some flat sides a quarry or the frost has left, their edges worn round. */
export function rock(detail: number, seed: number): BufferGeometry {
	const roll = dice(seed);
	const sides = Array.from({ length: 13 }, () => {
		const n = new Vector3(roll() - 0.5, (roll() - 0.5) * 0.9, roll() - 0.5).normalize();
		return { n, off: 0.3 + 0.16 * roll() };
	});
	const ball = new IcosahedronGeometry(1, detail);
	const g = mergeVertices(ball.deleteAttribute('normal').deleteAttribute('uv'));
	const at = g.getAttribute('position');
	const p = new Vector3();
	for (let i = 0; i < at.count; i++) {
		p.fromBufferAttribute(at, i).normalize();
		// How far the block reaches this way, its sides blended where they meet.
		let sum = 0.5 ** -SHARP;
		for (const { n, off } of sides) sum += Math.max(n.dot(p) / off, 0) ** SHARP;
		p.multiplyScalar(sum ** (-1 / SHARP));
		at.setXYZ(i, p.x * 1.12, p.y * 0.78, p.z * 0.92);
	}
	return broken(g);
}

/** Lights every side mostly as the flat it is, and a little as part of something round. */
function broken(round: BufferGeometry): BufferGeometry {
	round.computeVertexNormals();
	const g = round.toNonIndexed();
	const soft = (g.getAttribute('normal') as BufferAttribute).clone();
	g.computeVertexNormals();
	const own = g.getAttribute('normal');
	const [n, s] = [new Vector3(), new Vector3()];
	for (let i = 0; i < own.count; i++) {
		n.fromBufferAttribute(own, i).lerp(s.fromBufferAttribute(soft, i), 0.4).normalize();
		own.setXYZ(i, n.x, n.y, n.z);
	}
	round.dispose();
	return g;
}

/** Wet and dark as high as the river reaches, dusty above. `aWet`: the water's height beside it. */
const STONE = /* glsl */ `
	// From three sides, or the grain would be drawn out down every flank.
	vec3 side = abs(normalize(vUpward));
	vec2 skin_ = side.y > 0.6 ? vCity.xz : side.x > side.z ? vCity.zy : vCity.xy;
	float grain = cityNoise(skin_ * 13.0) * 0.45 + cityNoise(skin_ * 31.0 + 7.0) * 0.3 + cityNoise(skin_ * 83.0) * 0.25;
	diffuseColor.rgb *= 0.62 + 0.72 * grain;
	diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(-0.6, 0.3, normalize(vUpward).y);
	float lapped = smoothstep(0.14, 0.02, vCity.y - vWet + 0.08 * (grain - 0.5));
	diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.49, 0.44), lapped);`;
const WOOD = /* glsl */ `
	float fibre = cityNoise(vec2(dot(vCity.xz, vec2(3.0, 5.0)), vCity.y * 30.0)) * 0.5 + cityNoise(vCity.xz * 21.0) * 0.5;
	diffuseColor.rgb *= mix(vec3(0.17, 0.145, 0.115), vec3(0.42, 0.38, 0.32), fibre);
	diffuseColor.rgb *= mix(1.0, 0.5, smoothstep(0.2, 0.03, vCity.y - vWet));`;

function material(colour: string): MeshStandardMaterial {
	const own = weathered(new MeshStandardMaterial({ roughness: 0.9 }), {
		soak: 0.4,
		head: 'varying float vWet;',
		colour,
		rough: 'roughnessFactor = mix(roughnessFactor, 0.5, smoothstep(0.12, 0.0, vCity.y - vWet));'
	});
	const weather = own.onBeforeCompile;
	own.onBeforeCompile = (shader, renderer) => {
		weather.call(own, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float aWet;\nvarying float vWet;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;');
	};
	return own;
}

type Row = { mesh: InstancedMesh; wet: InstancedBufferAttribute; most: number; count: number };
/** Limestone, dolomite, a little that is rusty or dark; linear light. */
const PALE = new Color(0.7, 0.67, 0.6);
const GREY = new Color(0.42, 0.4, 0.35);
const BROWN = new Color(0.42, 0.34, 0.24);
const MOSSY = new Color(0.17, 0.165, 0.115);

/** A willow never stands alone on the gravel: young rods grow up around it into one thicket. */
export function thicket(sheet: Sheet, p: Prop): Prop[] {
	const out = [p];
	for (let k = 0; k < 4; k++) {
		const [a, b] = [0, 1].map((s) =>
			chance(Math.round(p.x * 7), Math.round(p.z * 7), 20 + k * 2 + s)
		);
		const [turn, away] = [(k + a!) * 1.571, p.size * (0.7 + 0.8 * b!)];
		const [x, z] = [p.x + Math.cos(turn) * away, p.z + Math.sin(turn) * away];
		const { here } = sheet;
		if (!sheet.read(x, z) || here.bed < 0.08 || here.edge < 0.1) continue;
		out.push({ ...p, x, z, y: here.level + here.bed, size: p.size * (0.4 + 0.35 * a!) });
	}
	return out;
}

type Drawn = (x: number, z: number) => boolean;

/** All that the bake has set and that lies there for good. */
export const lyingOn = (sheet: Sheet, drawn: Drawn): Thing[] =>
	propsOn(sheet)
		.filter((p) => drawn(p.x, p.z))
		.flatMap((p) => (p.kind === 'willow' ? thicket(sheet, p) : [p]))
		.map((p) => {
			const roll = chance(Math.round(p.x * 9), Math.round(p.z * 9), 4);
			sheet.read(p.x, p.z);
			return { ...p, roll, down: roll * 6.283, wet: sheet.here.level };
		});

/** The nearest are laid first, so what a slower card leaves out lies far off. */
const SHARE: Record<Quality, number> = { high: 1, medium: 0.6, low: 0.22 };

export class Stones {
	readonly object = new Group();
	private readonly rows: Record<Kind, Row>;
	private readonly last = new Vector3(Infinity, 0, 0);
	private quality?: Quality;
	private readonly place = new Matrix4();
	private readonly turn = new Quaternion();
	private readonly scale = new Vector3();
	private readonly at = new Vector3();
	private readonly axis = new Vector3();
	private readonly tint = new Color();
	private readonly grass = scrub(16, 0.5);
	private readonly bush = scrub(30, 0.16);

	/** `baked`: whatever lies there for good. Tiles that come and go bring their own and take it along. */
	constructor(
		private readonly sheet: Strewn,
		private readonly drawn: Drawn,
		private baked: readonly Thing[] = lyingOn(sheet as Sheet, drawn)
	) {
		const [stone, wood] = [material(STONE), material(WOOD)];
		this.rows = {
			stone: this.row('stone', rock(2, 3), stone),
			cobble: this.row('cobble', rock(1, 8), stone),
			crumb: this.row('crumb', rock(0, 5), stone),
			drift: this.row('drift', driftwood(), wood),
			root: this.row('root', roots(), wood),
			tuft: this.row('tuft', tuft(), this.grass.material),
			willow: this.row('willow', willow(), this.bush.material)
		};
		for (const kind of ['cobble', 'crumb', 'tuft'] as const)
			this.rows[kind].mesh.castShadow = false;
	}

	/** Other things lie there from now on. */
	lies(baked: readonly Thing[]): void {
		this.baked = baked;
		this.last.setX(Infinity);
	}

	private row(kind: Kind, shape: BufferGeometry, look: MeshStandardMaterial): Row {
		const most = REACH[kind][1];
		const mesh = new InstancedMesh(shape, look, most);
		const wet = new InstancedBufferAttribute(new Float32Array(most), 1);
		mesh.name = `${kind} of the river`;
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		shape.setAttribute('aWet', wet.setUsage(DynamicDrawUsage));
		mesh.setColorAt(0, this.tint);
		mesh.frustumCulled = false;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.count = 0;
		this.object.add(mesh);
		return { mesh, wet, most, count: 0 };
	}

	/** The colours of the year; leaves and grass take part in it, stones do not. */
	dress({ season }: Air): void {
		const { leaf, through, straw, dry } = YEAR[season];
		const living = [0, 1, 2].map((i) => 2.0 * underSky(leaf[i]!, through[i]!));
		this.grass.dress(
			new Color(living[0]!, living[1]!, living[2]!),
			new Color(straw[0], straw[1], straw[2]).multiplyScalar(0.95),
			Math.min(dry * 1.1, 0.55)
		);
		const [fresh, old, share, leaves] = WILLOW[season];
		this.bush.dress(new Color(fresh), new Color(old), share, leaves ? 1 : 0);
	}

	update({ camera, air, quality }: Pick<Frame, 'camera' | 'air' | 'quality'>): void {
		const eye = camera.position;
		this.dress(air);
		if (eye.distanceTo(this.last) < MOVE && quality === this.quality) return;
		this.last.copy(eye);
		this.quality = quality;
		const all = Object.values(this.rows);
		for (const row of all) row.count = 0;
		const near = this.baked
			.map((thing) => ({ thing, far: Math.hypot(thing.x - eye.x, thing.z - eye.z) }))
			.filter(({ thing, far }) => far < REACH[thing.kind][0] || thing.kind === 'stone')
			.sort((a, b) => a.far - b.far);
		for (const { thing, far } of near) {
			const kind = thing.kind === 'stone' ? stoneOf(thing.size, far) : thing.kind;
			if (far < REACH[kind][0]) this.lay(thing, kind);
		}
		const over = this.sheet.read(eye.x, eye.z) ? eye.y - this.sheet.here.level : 0;
		// From the roofs nobody tells a stone from its neighbour; the bank's own colour goes on.
		if (over < 60) strew(this.sheet, eye.x, eye.z, this.drawn, (thing) => this.lay(thing));
		for (const { mesh, wet, count } of all) {
			mesh.count = count;
			mesh.instanceMatrix.needsUpdate = wet.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		}
	}

	private lay(thing: Thing, kind = thing.kind): void {
		const row = this.rows[kind];
		if (row.count >= row.most * SHARE[this.quality ?? 'high']) return;
		const { place, turn, scale, at, axis, tint } = this;
		const { size, roll } = thing;
		const stony = kind === 'stone' || kind === 'cobble' || kind === 'crumb';
		const loose = stony || kind === 'drift';
		if (loose) axis.set(roll - 0.5, kind === 'drift' ? 6 : 2, 0.5 - roll).normalize();
		else axis.set(0, 1, 0);
		// What grows on a slope leans down it, a little to one side or the other.
		turn.setFromAxisAngle(axis, loose ? roll * 6.283 : -thing.down + (roll - 0.5) * 1.2);
		scale.set(size, size * (kind === 'stone' ? 0.75 + roll * 0.5 : 1), size);
		if (kind === 'tuft')
			scale.set(
				size,
				size * (0.7 + 0.6 * ((roll * 5.3) % 1)),
				size * (0.8 + 0.7 * ((roll * 9.1) % 1))
			);
		if (kind === 'willow') scale.set(size * 1.5, size * (1.05 + 0.4 * roll), size * 1.5);
		const lift = stony ? 0.1 : kind === 'drift' ? 0.05 : 0;
		at.set(thing.x, thing.y + lift * size, thing.z);
		row.mesh.setMatrixAt(row.count, place.compose(at, turn, scale));
		tint.setRGB(1, 1, 1);
		if (stony) {
			const own = (roll * 7.7) % 1;
			tint.copy(GREY).lerp(PALE, own);
			if (own > 0.86) tint.lerp(BROWN, 0.7);
			if (thing.mossy) tint.lerp(MOSSY, 0.45 + 0.45 * ((roll * 3.3) % 1));
		} else if (kind === 'root') tint.setRGB(0.62, 0.52, 0.42);
		row.mesh.setColorAt(row.count, tint);
		row.wet.setX(row.count, thing.wet);
		row.count++;
	}

	dispose(): void {
		for (const { mesh } of Object.values(this.rows)) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
			mesh.dispose();
		}
	}
}
