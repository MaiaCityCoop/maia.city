// What a game written in TypeScript imports: the two things the door puts into its sandbox, and
// their types. prelude.ts makes them. At run time this is one line that takes them from there.
import type { ClipName, Material, PieceName, SoundName, WHEN } from './contract';

export type V3 = readonly [x: number, y: number, z: number];
export type Colour = `#${string}`;
/** Metres of the place, radians; what is left out stays as it was. */
export type Pose = {
	x?: number;
	y?: number;
	z?: number;
	yaw?: number;
	pitch?: number;
	roll?: number;
	size?: number;
};
export type Piece = {
	kind: PieceName;
	size?: V3;
	at?: V3;
	turn?: V3;
	round?: number;
	material?: Material;
	colour?: Colour;
	list?: readonly (number | readonly number[])[];
};
type Mesh = { material?: Material; colour?: Colour; corners: number[]; triangles: number[] };
type Grip = Omit<Pose, 'size'> & { hand?: 'left' | 'right' };

export type Thing = {
	readonly id: number;
	readonly at: Required<Pose>;
	move(to?: Pose): Thing;
	gone(): void;
	/** Nobody walks through it; 0 ends that. */
	solid(r?: number, tall?: number): Thing;
	/** In the hand of a person of the game, or in the one a player sees themselves. */
	hold(who: Person | Player | null, grip?: Grip): Thing;
};
export type Stand = Pick<Pose, 'x' | 'y' | 'z' | 'yaw'>;
type Looks = { looks?: number; shirt?: Colour; trousers?: Colour; shoes?: Colour };
/** Somebody who belongs to the game. */
export type Person = {
	readonly id: number;
	readonly looks: number;
	readonly at: Required<Stand>;
	stand(to?: Stand): Person;
	act(clip: ClipName, speed?: number): Person;
	solid(r?: number, tall?: number): Person;
	leave(): void;
};
/** Somebody who is there and plays or looks on: the same object for as long as they stay. */
export type Player = Readonly<
	Record<'id' | 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'ahead' | 'side' | 'fast' | 'eye', number>
> & {
	readonly plays: boolean;
	readonly joined: boolean;
	readonly left: boolean;
	readonly key: boolean;
	readonly holds: boolean;
	readonly points: { readonly yaw: number; readonly pitch: number } | null;
	readonly looks?: undefined;
	offer(text?: string): void;
	bind(x: number, z: number, yaw: number): void;
	free(): void;
	look(wish: { from: V3; to: V3; lens?: number }): void;
	unlook(): void;
	out(): void;
	gift(): void;
};
type Heard = { x?: number; y?: number; z?: number; loud?: number; pitch?: number };

export type City = {
	readonly time: number;
	readonly step: number;
	readonly dt: number;
	readonly seed: number;
	readonly size: { readonly wide: number; readonly high: number; readonly deep: number };
	readonly when: typeof WHEN;
	chance(): number;
	shape(name: string, pieces: readonly Piece[]): string;
	mesh(name: string, mesh: Mesh): string;
	thing(name: string, at?: Pose & { colour?: Colour }): Thing;
	person(who?: Looks & Stand): Person;
	sound(name: SoundName, how?: Heard): void;
	score(ours: number, theirs: number): void;
	say(text: string, seconds?: number): void;
	line(row: number, text: string): void;
	floor(x: number, z: number): number;
	solid(x: number, z: number): number;
};
type Game = { start?(): void; step?(players: readonly Player[]): void };
type Door = { city: City; play(game: Game): void };

export const { city, play } = globalThis as unknown as Door;
