// What a part of the city gives so that it streams, and what it gets for it.
//
// The map is cut into tiles (city/tile.ts). A part says into which kinds of things it falls apart
// (plain bodies, cornices, roof crowns ...), how far from the eye each kind is worth its bytes, and
// how one kind of one tile becomes plain arrays. That is all it says. What is fetched, in which
// order, when it goes to the card and when it leaves is decided in one place (keeper.ts), for all
// parts together and under one limit.
//
//   file      a tile's bytes, fetched by the worker, the nearest first
//   build     in the worker: bytes to sheets of plain arrays, no three.js, no page, no clock
//   card      on the page: at most a megabyte or four milliseconds of a frame
//   shown     only when all sheets of the unit lie on the card; what it replaces goes in that frame
//   let go    card, arrays, solid bodies: when the eye is far, or when something nearer needs room
//
// What stands in one place (sites.ts) goes the same way as one tile of one kind. The page builds it
// itself, a few milliseconds a frame, with the code that builds it in the whole city.
import type { Object3D } from 'three';
import type { Box } from '../../city/geo';
import type { TileId } from '../../city/tile';

/** Whoever looks on. */
export type Eye = {
	x: number;
	z: number;
	/** Metres over the ground. */
	above: number;
	/** The way it looks on the plan, one metre long; and how fast it moves, metres a second. */
	ahead: readonly [number, number];
	speed: readonly [number, number];
};

type Numbers = Float32Array | Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array;
/** One list of a sheet's corners, by the name its shader knows. */
export type Row = { name: string; array: Numbers; size: number; unit?: boolean };

/** One draw call as plain arrays, so that a worker hands it over without a copy. */
export type Sheet = {
	rows: Row[];
	index: Uint16Array | Uint32Array;
	/** The ball around it: middle and radius. */
	ball: [x: number, y: number, z: number, radius: number];
	/** Rows of the skins' picture it uses (skins.ts), and what is written in them. */
	skins?: { first: number; many: number; words: Uint32Array };
	/** Copies of the drawn thing, for sheets that are drawn many times over. */
	copies?: number;
};

export type Kind = {
	name: string;
	/** Metres from the eye up to which it is wanted, for each tile that has any. */
	reach(eye: Eye, id: TileId): number;
	/** Metres it is ranked nearer than it lies: walls come before the gutters on them. */
	first?: number;
	/** The kind it stands on: gutters without a wall would hang in the air. */
	on?: string;
};

/** Bytes on the graphics card, and bytes of the arrays a page keeps for as long as a thing stands. */
export type Weight = { card: number; page: number };
export const NOTHING: Weight = { card: 0, page: 0 };
export const plus = (a: Weight, b: Weight, times = 1): Weight => ({
	card: a.card + b.card * times,
	page: a.page + b.page * times
});
/** Whether a weight is under a lid, in both numbers. */
export const under = (a: Weight, lid: Weight): boolean => a.card <= lid.card && a.page <= lid.page;

/** A tile as it is listed before anything of it is built: where its things stand, and what each kind
 * weighs. The bake counts it; whoever cannot count says the most it will ever be, and has a gate
 * that holds them to it, for the lid believes these numbers. */
export type TileNote = {
	id: TileId;
	box: Box;
	/** Where it really stands, if that is a few spots in a wide box: the nearest one counts. */
	spots?: readonly (readonly [x: number, z: number])[];
	/** By kind; a number alone is bytes on the card, and nothing stays on the page. */
	bytes: Readonly<Record<string, number | Weight>>;
	/** The part of the city that takes the place of all of it where that part stands. */
	instead?: string;
};
export const weightIn = ({ bytes }: TileNote, kind: string): Weight => {
	const it = bytes[kind] ?? 0;
	return typeof it === 'number' ? { card: it, page: 0 } : it;
};

/** One part of the city that streams. */
export type Part = {
	name: string;
	kinds: readonly Kind[];
	/** The most it may hold at a time; without it only the lid of all together counts. */
	most?: Weight;
	tiles: readonly TileNote[];
	/** Builds on the page and not in the worker: of these one is made at a time, beside the others. */
	here?: boolean;
	/** Whether something else stands in the place of a tile right now: then nobody asks for it. */
	rests?(note: TileNote): boolean;
	/** Asks the worker for the sheets of one kind of one tile. Whoever builds `here` hands over the
	 * thing itself, unseen and on the card already, and stops when `still` says that nobody wants it
	 * any more: then it leaves nothing behind, and what it answers is not looked at. */
	build(tile: TileId, kind: string, still: () => boolean): Promise<Sheet[] | Object3D>;
	/** Makes a thing of the city out of sheets, not to be seen yet; called on the page. */
	dress?(kind: string, sheets: Sheet[], tile: TileId): Object3D;
	/** All of it is on the card: it is seen from now on, and the coarse thing in its place is not. */
	shown(tile: TileId, kind: string, object: Object3D): void;
	/** It goes. If it was `seen`, whatever stood there before comes back in this very frame. */
	gone(tile: TileId, kind: string, object: Object3D, seen: boolean): void;
	/** Sheets that came too late and were never dressed. */
	refused?(sheets: Sheet[]): void;
	/** What stands only around the eye (around.ts). */
	around?: Around;
};

export type Around = {
	/** Metres over the ground from which on nobody sees it. */
	above: number;
	/** Metres the eye moves before it is made anew, and the most bytes it may weigh. */
	step: number;
	most: number;
	build(x: number, z: number): Promise<Sheet[]>;
	dress(sheets: Sheet[]): Object3D;
	/** Bytes of what stands. */
	weight(object: Object3D): number;
	shown(object: Object3D): void;
	gone(object: Object3D): void;
	refused(sheets: Sheet[]): void;
};

export const keyOf = (tile: TileId, kind: string): string => `${tile} ${kind}`;

/** Bytes of a sheet's lists. */
export const weightOf = ({ rows, index, skins }: Sheet): number =>
	rows.reduce((sum, { array }) => sum + array.byteLength, index.byteLength) +
	(skins?.words.byteLength ?? 0);
