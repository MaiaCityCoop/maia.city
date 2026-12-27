// What the parts of the game hand each other: balls, what a ball meets, and people with a bat.
import type { ClipName } from '../../../modules/door/contract';
import type { Person, Thing } from '../../../modules/door/script';
import type { Game } from './table';

export type Two = readonly [number, number];
export type Three = readonly [number, number, number];
export type Spot = { x: number; z: number };
export type Ball = Record<'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'wx' | 'wy' | 'wz', number>;
/** What a ball meets: how hard, and on a table which one and on which side of its net. */
export type Met = {
	on: 'table' | 'net' | 'cord' | 'ground' | 'bush';
	hard: number;
	tz?: number;
	side?: number;
};
/** Where and when the next stroke can best be made. */
export type Plan = { at: number; x: number; y: number; z: number };
/** Something that happens at a time, or as soon as `ready` says so. */
export type Later = [at: number, act: () => void, ready?: () => boolean];

/** Somebody with a bat; the visitor has no body `p` of ours. */
export type Mate = Spot & {
	name: string;
	/** How far off their strokes go. */
	skill: number;
	yaw: number;
	/** Speed, the corners on their way, where it ends, and where they look there. */
	v: number;
	way: Spot[];
	goal: Spot;
	face: number;
	pace: number;
	rest: ClipName;
	clip: ClipName | '';
	/** Until when an act of theirs lasts. */
	busy: number;
	lives: number;
	/** They are next, and keep their eyes on the table. */
	keen?: boolean;
	/** The end of the table they stand at: 1 or -1. */
	side: number;
	bat: Thing;
	p?: Person;
	out?: boolean;
	/** The game the visitor has chosen. */
	game?: Game | null;
};
