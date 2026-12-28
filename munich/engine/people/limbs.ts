// How the parts of a body stand at a second: the sum that `boneOf` in people-glsl.ts does on the
// card, once more for whoever is near. Where frames are gathered (render/gather), each part of the
// nearest bodies has a way back of its own; without it a swinging arm would be a coarse one.
import { Matrix4 } from 'three';
import { type Movers, PARTS } from '../render/gather/movers';
import { B, BONES } from './motion/bones';
import { type Clip, CLIPS, clip as clipOf, hold, HOLDS, WIDTH } from './motion/clips';
import type { People, Place } from './table';

/** One bone stands for each part: chest, upper and lower arms, thighs and shins. */
const PART = [B.chest, B.upperL, B.foreL, B.upperR, B.foreR, B.thighL, B.shinL, B.thighR, B.shinR];
/** Which part a corner on any bone goes along with: hands and feet with what they hang on, a pram
 * with the chest, an umbrella with the arm that holds it. */
const ALONG = [0, 0, 0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 0, 4];
/** For the shader of near bodies: whose part a corner is (Movers.drawnBy). */
export const LIMB_GLSL = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	const int PART[${BONES.length}] = int[${BONES.length}](${ALONG.join(', ')});
	mover = int(aWhat.x) * ${PARTS} + PART[int(b.y) % 32];`;
/** Limbs are small: one three metres away is worth as much as a whole body at twelve. */
const SMALL = 4;
const CALM = hold('calm');
const [DOG, DOG_STANDS, STANDS] = [clipOf('dogWalk'), clipOf('dogStand'), clipOf('stand')];

const part = (v: number) => v - Math.floor(v);
type Bone = Float64Array;
const bone = (): Bone => new Float64Array(12);

export class Limbs {
	private readonly a = bone();
	private readonly chest = bone();
	private readonly out = bone();
	private readonly rest = bone();
	/** Where in standing whoever is told of is, and how far they have come to it (plan/behind.ts). */
	private stood = 0;
	private still = 0;
	private readonly matrix = new Matrix4();

	constructor(
		private readonly movers: Movers,
		private readonly people: People,
		/** All poses, as `bakePoses` has them: the upper three rows of every bone's matrix. */
		private readonly poses: Float32Array
	) {}

	/** Tells of somebody who is `far` away where they are, and the nearer ones' arms and legs. `within`
	 * is the frame their places are told in: a tram's, for those aboard. */
	tell(i: number, far: number, time: number, wet: boolean, at: Place, within: Matrix4): void {
		const { movers } = this;
		const count = movers.wants(far * SMALL) ? PART.length : movers.wants(far) ? 1 : 0;
		if (!count) return;
		const { rows } = this.people;
		const row = (n: number) => this.people.row(i, n);
		const [pace, , moves, holds] = rows.subarray(row(1), row(1) + 4) as unknown as number[];
		const [scale, seed] = [rows[row(2)]!, rows[row(5)]!];
		const move = Math.floor(moves!);
		const clip = CLIPS[move]!;
		this.still = moves! - move;
		this.stood = time / CLIPS[move === DOG ? DOG_STANDS : STANDS]!.round + seed;
		const gone = pace! > 0 ? rows[row(0) + 3]! + pace! * time : time;
		const phase = gone / (pace! > 0 ? clip.round * scale : clip.round) + seed;
		const [c, s] = [Math.cos(at.heading), Math.sin(at.heading)];
		const m = this.matrix.elements;
		for (let k = 0; k < count; k++) {
			this.stands(PART[k]!, move, phase, holds!, wet, seed);
			const { out } = this;
			for (let j = 0; j < 4; j++) {
				const by = j === 3 ? scale : 1;
				const [x, y, z] = [out[j]! * by, out[4 + j]! * by, out[8 + j]! * by];
				m[4 * j] = c * x - s * z;
				m[4 * j + 1] = y;
				m[4 * j + 2] = s * x + c * z;
			}
			m[12]! += at.x;
			m[13]! += at.y;
			m[14]! += at.z;
			this.matrix.premultiply(within);
			movers.tell(i, k ? far * SMALL : far, m, k);
		}
	}

	/** One bone's matrix into `out`, by rows. */
	private stands(
		b: number,
		move: number,
		phase: number,
		holds: number,
		wet: boolean,
		seed: number
	) {
		const { out, chest, a } = this;
		const clip = CLIPS[move]!;
		const [left, right] = [b >= B.upperL! && b <= B.handL!, b >= B.upperR! && b <= B.handR!];
		const own = left ? Math.floor(holds / 16) : right ? (wet ? 1 : holds % 16) : 0;
		if (!own) {
			this.goes(move, phase, b, out);
			if (move > 2 || !(left || right)) return;
			const swing = (left ? 0.18 : -0.18) * (part(seed * 23) - 0.5);
			const calm = 1.05 * part(seed * 57) - 0.25 + swing;
			this.goes(move, phase, B.chest!, chest);
			this.moving(HOLDS[CALM]!, phase, b, a);
			for (let r = 0; r < 3; r++)
				for (let j = 0; j < 4; j++) {
					const k = 4 * r + j;
					out[k]! += (times(chest, a, r, j) - out[k]!) * calm;
				}
			return;
		}
		const arms = HOLDS[own - 1]!;
		this.goes(move, phase, B.chest!, chest);
		this.moving(arms, own === CALM + 1 ? phase : (phase * clip.round) / arms.round, b, a);
		for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) out[4 * r + j] = times(chest, a, r, j);
	}

	/** The movement of a bone, eased into standing for whoever waits on their way. */
	private goes(move: number, phase: number, b: number, to: Bone): void {
		const { rest, still, stood } = this;
		this.moving(CLIPS[move]!, phase, b, to);
		if (still <= 0) return;
		this.moving(CLIPS[move === DOG ? DOG_STANDS : STANDS]!, stood, b, rest);
		for (let j = 0; j < 12; j++) to[j]! += (rest[j]! - to[j]!) * still;
	}

	private moving({ row, poses }: Clip, phase: number, b: number, to: Bone): void {
		const at = part(phase) * poses;
		const k = Math.floor(at);
		const from = (n: number) => ((row + n) * WIDTH + b * 3) * 4;
		const [p, q] = [from(k), from((k + 1) % poses)];
		for (let j = 0; j < 12; j++)
			to[j] = this.poses[p + j]! + (this.poses[q + j]! - this.poses[p + j]!) * (at - k);
	}
}

/** One number of the product of two such matrices. */
function times(a: Bone, b: Bone, r: number, j: number): number {
	const sum = a[4 * r]! * b[j]! + a[4 * r + 1]! * b[4 + j]! + a[4 * r + 2]! * b[8 + j]!;
	return j === 3 ? sum + a[4 * r + 3]! : sum;
}
