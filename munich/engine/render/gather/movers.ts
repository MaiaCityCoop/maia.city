// Who walks or drives by, close enough to be looked at. What a frame shows of them lay elsewhere in
// the last one than the ground behind them, so each of the nearest has a way back of its own
// (back.ts). Its number in this list goes into the picture's fourth number, beside the share of
// direct light, and from there through the film to the gathering: that costs no memory at all.
import type { IUniform, Material, Object3D } from 'three';

/** The city itself has the first way back. Which of five pixels and which of these ways: that just
 * fits into the 255 steps of a picture's fourth number (gather.glsl.ts). */
export const WAYS = 51;
/** The last one is for those who move and nobody knows how: they are seen in each frame alone. */
export const LOST = WAYS - 1;
/** And this for water: it stays where it is, but what it shows is another thing soon. */
export const FLOWS = WAYS - 2;
const LISTED = WAYS - 3;
/** Whoever may ask for a place in one frame, and how far away it is still worth one, in metres. */
const ROOM = 512;
const REACH = 50;
/** Kinds of movers that a number is told apart by, and parts of a body that move each their own way.
 * Places come and go with the eye, and each brings its own kinds: after so many the first number is
 * given out again, long after whoever had it has gone. */
export const KINDS = 1024;
export const PARTS = 16;
/** Three directions and a place, as in the first three rows of a matrix. */
export const STANCE = 12;

/** Who asked in one frame: their numbers, how far they are and how they stand. */
class Asked {
	readonly who = new Int32Array(ROOM);
	readonly far = new Float32Array(ROOM);
	readonly how = new Float64Array(ROOM * STANCE);
	count = 0;

	find(who: number): number {
		for (let i = 0; i < this.count; i++) if (this.who[i] === who) return i;
		return -1;
	}
}

let [now, before] = [new Asked(), new Asked()];
const order: number[] = [];
const uMovers = { value: new Int32Array(LISTED).fill(-1) };
let kinds = 0;
/** The kind of all who are never told of. */
const SILENT = 0;
/** The surfaces that draw them (`refine` in finer.ts asks for it). */
export type Drawn = { who: string; uniforms: Record<string, IUniform>; where?: string };
export const drawn = new WeakMap<Material, Drawn>();

/** One kind of thing that moves: the people, the vehicles of one fleet. */
export class Movers {
	readonly kind: number;
	readonly uniforms: Record<string, IUniform>;

	/** `tells`: whether anybody will ever tell where they are. */
	constructor(tells = true) {
		this.kind = tells ? 1 + (kinds++ % (KINDS - 1)) : SILENT;
		this.uniforms = { uMovers, uKind: { value: this.kind } };
	}

	/** This surface draws them; `who` is a line of its vertex shader that sets `mover`, for each
	 * corner: the number it belongs to times PARTS, and its part; or -1, if nobody tells of them. */
	drawnBy(material: Material, who: string, where?: string): void {
		drawn.set(material, { who, uniforms: this.uniforms, where });
	}

	/** Whether one so far away may get a place at all. */
	wants(far: number): boolean {
		return listing.on && far < REACH;
	}

	/** Where one of them, or a part of it, is in this frame, as a matrix has it: sideways, up, ahead,
	 * place. The nearest get the places. */
	tell(id: number, far: number, matrix: ArrayLike<number>, part = 0): void {
		if (!this.wants(far) || now.count === ROOM) return;
		const i = now.count++;
		now.who[i] = (id * PARTS + part) * KINDS + this.kind;
		now.far[i] = far;
		for (let k = 0; k < STANCE; k++) now.how[i * STANCE + k] = matrix[k + Math.floor(k / 3)]!;
	}
}

/** Drops and flakes, so small and quick that each is in one place for one frame only: what they lie
 * before is seen in that frame alone, or the many would wash them away. */
export const glimpsed = new WeakSet<Material>();
/** They have no way back, only their cover: times this it is far above any place there is, and taken
 * off instead, as from water that is mixed in (`flows`), far below. */
export const GLIMPSE = 16000;

/** Rooms that drive along with whoever looks, and their own body: nothing is nearer. */
const followed: { thing: WeakRef<Object3D>; movers: Movers }[] = [];
export const HERE = 1;
/** Something with a matrix of its own, drawn by a surface that draws nothing else. */
export function follow(thing: Object3D, material: Material): void {
	const movers = new Movers();
	movers.drawnBy(material, '');
	followed.push({ thing: new WeakRef(thing), movers });
}

/** A surface of water; `where`: what its shader of colours says of a pixel that is none. */
export function flows(material: Material, where?: string): void {
	new Movers(false).drawnBy(material, 'mover = -2;', where);
}

/** What goes farther than this in a second, seen from one metre away, is somewhere else before a
 * long past has come together: a pixel or two of a tablet's screen. */
const QUIVERS = 0.0025;
/** Leaves and reeds in the wind go to and fro each in their own way, and one that is laid to what it
 * was a third of a second ago gets woolly. As near as they are seen to move they are taken as water
 * is, and beyond that as whatever stands. In words of the vertex shader: how many metres they go in
 * a second, and how far away they are. */
export function sways(material: Material, swings: string, far: string): void {
	new Movers(false).drawnBy(material, `mover = ${swings} > ${far} * ${QUIVERS} ? -2 : 0;`);
}

/** Nobody is asked for a place while no frames are gathered. */
export const listing = { on: false };

/** For `drawnBy`, where each thing of a batch is one mover. */
export const BATCHED = `mover = int(getIndirectIndex(gl_DrawID)) * ${PARTS};`;

/** For a vertex shader: the place of one of them in the list, or none. */
export const LISTED_GLSL = /* glsl */ `
uniform int uMovers[${LISTED}];
uniform int uKind;
flat varying float vMover;
/** Its own place, or that of the body it is a part of. */
float placeOf(int mover) {
	if (mover < 0) return mover < -1 ? ${FLOWS}.0 : ${LOST}.0;
	int own = mover * ${KINDS} + uKind, whole = mover / ${PARTS} * ${PARTS * KINDS} + uKind;
	float found = 0.0;
	for (int i = 0; i < ${LISTED}; i++) {
		if (uMovers[i] == own) return float(i + 1);
		if (uMovers[i] == whole) found = float(i + 1);
	}
	return found;
}
`;

/** Gives the places to the nearest that have moved since the last frame, and tells for each how it
 * stood then and how it stands now. */
export function list(each: (place: number, then: Float64Array, now: Float64Array) => void): void {
	for (let i = followed.length - 1; i >= 0; i--) {
		const { thing, movers } = followed[i]!;
		const it = thing.deref();
		if (!it) followed.splice(i, 1);
		else if (it.visible) movers.tell(0, HERE, it.matrixWorld.elements);
	}
	uMovers.value.fill(-1);
	order.length = 0;
	for (let i = 0; i < now.count; i++) order.push(i);
	order.sort((a, b) => now.far[a]! - now.far[b]!);
	let place = 0;
	for (const i of order) {
		if (place === LISTED) break;
		const j = before.find(now.who[i]!);
		if (j < 0) continue;
		const [is, was] = [stance(now, i), stance(before, j)];
		if (is.every((v, k) => v === was[k])) continue;
		uMovers.value[place++] = now.who[i]!;
		each(place, was, is);
	}
	[now, before] = [before, now];
	now.count = 0;
}
/** Nobody has a place any more. */
export function unlist(): void {
	listing.on = false;
	now.count = before.count = 0;
	uMovers.value.fill(-1);
}
const stance = ({ how }: Asked, i: number) => how.subarray(i * STANCE, (i + 1) * STANCE);
