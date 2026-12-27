// The people of a game: made of the city's own bodies, hair and clothes, drawn in one call and one
// more for their shadows. They do what moments.ts knows, walk as fast as they are moved, and go
// from one movement into the next within a fifth of a second. The player's own arms are one more.
import { DoubleSide, Group, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { closeChest, openChest } from '../../engine/lake/chest';
import { packed, PLAIN } from '../../engine/people/build';
import { CHUNK_HEAD, ChunkMesh } from '../../engine/people/chunks';
import { someone } from '../../engine/people/crowd';
import { graft, type Graft, shadowOf } from '../../engine/people/graft';
import { READ_LIBRARY, table } from '../../engine/people/library';
import { B, JOINT } from '../../engine/people/motion/bones';
import { COLOUR, LIGHT, RELIEF, ROUGH, SKIN } from '../../engine/people/skin';
import { type Look, lookOf } from '../../engine/people/wardrobe';
import { newSitting, settle } from '../../engine/play/boats/crew/body';
import { AT, HEAD, PAINTED, PLACE, WIDTH } from '../../engine/play/boats/crew/skin';
import { weathered } from '../../engine/surface';
import type { Season } from '../../film/types';
import { CLIPS, type ClipName, MOST, ROUND } from '../door/contract';
import { lay, NUMBERS, readAt, type Reel, STRIDE } from './reel';
import type { Grip } from './things';

/** Metres up to which a person is made of the finest pieces, then of fine and plain ones. */
const [CLOSE, NEAR, FAR, SHADED] = [4.5, 11, 26, 45];
/** Seconds from one movement into the next. */
const BLEND = 0.18;
const ROWS = MOST.people + 1;
/** The row of whoever plays. */
const OWN = MOST.people;
/** The middle of a closed hand on the standing body. */
const palm = (hand: 0 | 1): [number, number, number] => {
	const [x, y, z] = hand ? JOINT.handL : JOINT.handR;
	return [x + (hand ? 0.03 : -0.03), y - 0.088, z];
};
const PALMS = [palm(0), palm(1)].map((p) => new Matrix4().makeTranslation(...p));

type Folks = { row: number; at: Spot; to: Spot; look: Look; clip: number; round: number } & {
	/** Seconds or strides since the movement began, how fast it goes, and what came before it. */
	t: number;
	speed: number;
	since: number;
	was: Float64Array;
	now: Float64Array;
	new: boolean;
	worn: { close: number[]; fine: number[]; plain: number[] };
};
type Spot = { x: number; y: number; z: number; yaw: number };
const [bone, body, grip] = [new Matrix4(), new Matrix4(), new Matrix4()];
const [eye, way] = [new Vector3(), new Quaternion()];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const round = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Folk {
	readonly object = new Group();
	private readonly chest = openChest();
	private readonly closest = this.chest.wardrobe.closest();
	private readonly folks = new Map<number, Folks>();
	private readonly free = Array.from({ length: MOST.people }, (_, i) => MOST.people - 1 - i);
	private readonly data = new Float32Array(WIDTH * ROWS * 4);
	private readonly rows = table(this.data, WIDTH, ROWS);
	private readonly bodies: ChunkMesh;
	private readonly shades: ChunkMesh;
	private readonly sitting = newSitting();
	private own?: Folks['worn'];

	constructor(
		private readonly season: Season,
		private readonly reel: Reel
	) {
		const g: Graft = {
			name: 'crew',
			uniforms: { uCrew: { value: this.rows }, uLibrary: { value: this.chest.texture } },
			head: `${CHUNK_HEAD}\n${READ_LIBRARY}\n${HEAD}`,
			body: PLACE + PAINTED,
			...{ normal: RELIEF, light: LIGHT }
		};
		const skin = { head: SKIN, colour: COLOUR, rough: ROUGH };
		const material = graft(
			weathered(new MeshStandardMaterial({ side: DoubleSide }), {
				...{ soak: 0.3, film: 0.6, snow: false, ...skin }
			}),
			g
		);
		const thin = { ...g, name: 'game thin', body: `${g.body}\nplaceNow -= normalNow * 0.012;` };
		this.bodies = new ChunkMesh(material, 9000);
		this.bodies.receiveShadow = true;
		this.bodies.name = 'people of a game';
		this.shades = new ChunkMesh(material, 3000).castOnly(shadowOf(thin), 90);
		this.object.add(this.bodies, this.shades);
	}

	get count(): number {
		return this.folks.size;
	}
	get triangles(): number {
		return this.bodies.used * 32;
	}

	add([id, looks, shirt, trousers, shoes]: Float64Array): void {
		const row = this.free.pop()!;
		const look = lookOf(someone(looks! * 7919 + 13, { kind: 'adult' }), this.season);
		const inks = [shirt!, trousers!, shoes!];
		inks.forEach((ink, i) => {
			if (ink >= 0) look.colours[i + 2] = ink;
		});
		const spot = (): Spot => ({ x: 0, y: 0, z: 0, yaw: 0 });
		this.folks.set(id!, {
			...{ row, look, at: spot(), to: spot(), clip: 0, round: 0, t: looks! % 9, speed: 1 },
			...{ since: 9, was: new Float64Array(NUMBERS), now: new Float64Array(NUMBERS), new: true },
			worn: this.dress(row, look)
		});
	}

	/** Writes colours and build into a row, and says which pieces are drawn. */
	private dress(row: number, look: Look): Folks['worn'] {
		const { wardrobe } = this.chest;
		const o = row * WIDTH * 4;
		this.data.set(look.colours, o + AT.colours * 4);
		const light = look.pieces.some((n) => n === 'shirt' || n === 'dress') ? 1 : -1;
		const build = packed(look.girth, look.build ?? PLAIN) * light;
		this.data.set([((row * 0.37) % 1) + 0.01, 0, build, look.head], o + AT.more * 4);
		const plain = look.pieces.map((n) => wardrobe.worn(look, n));
		return { plain, fine: plain, close: plain.map((id) => this.closest[id] || id) };
	}

	stand([id, x, y, z, yaw]: Float64Array): void {
		const one = this.folks.get(id!);
		if (!one) return;
		Object.assign(one.to, { x, y, z, yaw });
		if (one.new || Math.hypot(one.at.x - x!, one.at.z - z!) > 3) Object.assign(one.at, one.to);
		one.new = false;
	}

	act([id, clip, speed]: Float64Array): void {
		const one = this.folks.get(id!);
		if (!one) return;
		one.speed = speed!;
		// Who walks already goes on walking; who kicks again kicks from the start.
		if (one.clip === clip! && clip! < ROUND) return;
		this.begins(one, clip!);
		if (clip! < ROUND) one.round = clip!;
	}

	private begins(one: Folks, clip: number): void {
		one.was.set(one.now);
		one.clip = clip;
		one.t = 0;
		one.since = 0;
	}

	leave(id: number): void {
		const one = this.folks.get(id);
		if (!one) return;
		this.folks.delete(id);
		this.free.push(one.row);
	}

	/** Where somebody stands, or undefined when they have left. */
	at(id: number): Readonly<Spot> | undefined {
		return this.folks.get(id)?.to;
	}

	stepped(): void {
		for (const { at, to } of this.folks.values()) Object.assign(at, to);
	}

	begin(): void {
		this.bodies.begin();
		this.shades.begin();
	}

	/** Brings everybody on by `dt`, `share` of the way between two steps that are `step` apart.
	 * `from` is the eye, in the place's own metres. */
	draw(dt: number, share: number, step: number, from: { x: number; y: number; z: number }): void {
		eye.set(from.x, from.y, from.z);
		for (const one of this.folks.values()) {
			const { at, to, look, now, was } = one;
			const clip = CLIPS[one.clip] as ClipName;
			const { scale } = look;
			const turn = round(at.yaw, to.yaw);
			const yaw = at.yaw + turn * share;
			if (clip === 'walk' || clip === 'run') {
				// Feet stand still on the ground: a stride is as long as the way that is walked.
				const [dx, dz] = [to.x - at.x, to.z - at.z];
				const ahead = dx * Math.sin(yaw) - dz * Math.cos(yaw);
				const far = Math.sign(ahead || 1) * Math.hypot(dx, dz) + Math.abs(turn) * 0.25;
				one.t += (far / step / (STRIDE[clip] * scale)) * dt;
			} else one.t += dt * one.speed;
			const { long, round: again } = this.reel.clips[one.clip]!;
			if (!again && one.t >= long) this.begins(one, one.round);
			readAt(this.reel, one.clip, one.t, now);
			one.since += dt;
			const s = Math.min(one.since / BLEND, 1);
			const w = s * s * (3 - 2 * s);
			if (w < 1) for (let k = 0; k < NUMBERS; k++) now[k] = mix(was[k]!, now[k]!, w);
			body.makeRotationY(-yaw);
			body.setPosition(mix(at.x, to.x, share), mix(at.y, to.y, share), mix(at.z, to.z, share));
			this.pose(one.row, look, now, body);
			const far = Math.hypot(body.elements[12]! - eye.x, body.elements[14]! - eye.z);
			this.put(one.row, one.worn, far);
		}
	}

	private pose(row: number, look: Look, now: ArrayLike<number>, where: Matrix4): void {
		const { sitting } = this;
		lay(now, look.scale, sitting);
		[sitting.scale, sitting.girth, sitting.head] = [look.scale, look.girth, look.head];
		sitting.shoulders = Math.round(look.build?.shoulders ?? 0) * 0.032;
		this.write(row, where);
	}

	private write(row: number, where: Matrix4): void {
		const o = row * WIDTH * 4;
		settle(this.sitting, this.data, o);
		const e = where.elements;
		for (let r = 0; r < 3; r++)
			for (let c = 0; c < 4; c++) this.data[o + (AT.boat + r) * 4 + c] = e[c * 4 + r]!;
	}

	private put(row: number, worn: Folks['worn'], far: number): void {
		const { pieces } = this.chest.library;
		const less = far < NEAR ? 0 : far < FAR ? 1 : 2;
		for (const id of far < CLOSE ? worn.close : worn.fine)
			this.bodies.put(row, pieces[id + (far < CLOSE ? 0 : less)]!);
		if (far < SHADED) for (const id of worn.plain) this.shades.put(row, pieces[id + 1]!);
	}

	/** The player's own arms, seen from their own eyes: hands where the game holds something. */
	arms(where: Matrix4, eyes: number, hands: readonly [Vector3 | null, Vector3 | null]): void {
		if (!this.own) {
			const look = lookOf(someone(4711, { kind: 'adult' }), this.season);
			const arms = look.pieces.filter((n) => n === 'shirt' || !/^(head|hair|glass|sun)/.test(n));
			this.own = this.dress(OWN, { ...look, pieces: arms, scale: 1, girth: 1, head: 1 });
		}
		const { sitting } = this;
		readAt(this.reel, 0, 0, this.numbers);
		// The hips hang below the eyes, a little behind them, so the chest is not in the picture.
		lay(this.numbers, 1, sitting);
		[sitting.scale, sitting.girth, sitting.head, sitting.shoulders] = [1, 1, 1, 0];
		[sitting.y, sitting.z] = [eyes - 0.74, 0.16];
		for (const i of [0, 1] as const) {
			// The door says right first, a body has its left hand first.
			const hand = hands[i === 0 ? 1 : 0];
			if (hand) Object.assign(sitting.hands[i], { x: hand.x, y: hand.y, z: hand.z });
			if (hand) Object.assign(sitting.hands[i], { ux: i ? -0.5 : 0.5, uy: -0.62, uz: 0.6 });
		}
		this.write(OWN, where);
		const { pieces } = this.chest.library;
		for (const id of this.own.close) this.bodies.put(OWN, pieces[id]!);
	}
	private readonly numbers = new Float64Array(NUMBERS);

	/** Where something in a hand is now, or false if nobody of that name is here. What the player
	 * holds moves their hand; what somebody else holds lies in theirs. */
	hand({ who, hand, from, to }: Grip, share: number, out: Matrix4): boolean {
		const row = who < 0 ? OWN : this.folks.get(who)?.row;
		if (row === undefined) return false;
		const o = row * WIDTH * 4;
		this.read(out, o + AT.boat * 4).multiply(this.read(bone, o + (hand ? B.handL : B.handR) * 12));
		grip.makeRotationFromQuaternion(way.slerpQuaternions(from.way, to.way, share));
		if (who >= 0) grip.setPosition(eye.lerpVectors(from.at, to.at, share));
		out.multiply(PALMS[hand]!).multiply(grip);
		return true;
	}

	private read(m: Matrix4, a: number): Matrix4 {
		const { data: d } = this;
		const e = m.elements;
		for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = d[a + r * 4 + c]!;
		e[3] = e[7] = e[11] = 0;
		e[15] = 1;
		return m;
	}

	end(): void {
		this.bodies.end();
		this.shades.end();
		this.rows.needsUpdate = true;
	}

	dispose(): void {
		for (const mesh of [this.bodies, this.shades]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.rows.dispose();
		closeChest();
	}
}
