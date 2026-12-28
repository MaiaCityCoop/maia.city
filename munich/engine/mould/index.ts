// Moulded things (landmarks, statues, fountains, bridges) as bodies: each is cut out of its own
// shape (cut.ts) once somebody comes near, for moulding all of them would hold up the
// opening of the city. A part hands its models over and adds `solids` to its Indoors; a gate that
// wants every body of the city at once asks bodiesOfMoulds().
import type { BufferGeometry } from 'three';
import type { HeightAt } from '../../city/height';
import type { Body } from '../body';
import { type Solids, solidsOf } from '../move/solids';
import type { Indoors } from '../move/space';
import type { Frame } from '../part';
import { made } from '../render/queue';
import { cutting, type Limits } from './cut';

export type Mould = {
	name: string;
	/** Its middle and the radius that holds all of it. */
	at: readonly [number, number];
	reach: number;
	/** The shape as whoever stands before it sees it, in the city's metres. */
	shape?(): Pick<BufferGeometry, 'attributes' | 'index'>;
	/** Bodies the part can name itself, where only the finding of their places takes long. */
	bodies?(): readonly Body[];
	/** What it stands on, where that is not the land everybody walks on: the bed under a bridge. */
	land?: HeightAt;
} & Limits;

/** Metres before its edge at which a thing gets its bodies: more than a drone flies in a second. */
const AHEAD = 24;
/** Metres over the ground above which nothing of the street can be touched. */
const HIGH = 80;

export const bodiesOfMould = (mould: Mould, land: HeightAt): Body[] =>
	made(bodiesInPieces(mould, land));

/** The same in pieces, for whoever builds beside a running picture. */
export function* bodiesInPieces(mould: Mould, land: HeightAt): Generator<void, Body[]> {
	const named = mould.bodies?.() ?? [];
	if (!mould.shape) return [...named];
	const { attributes, index } = mould.shape();
	yield;
	const own = { position: attributes.position!.array, index: index?.array };
	return [...named, ...(yield* cutting(own, mould.name, mould.land ?? land, mould))];
}

export const bodiesOfMoulds = (list: readonly Mould[], land: HeightAt): Body[] =>
	list.flatMap((mould) => bodiesOfMould(mould, land));

/** What a part brings that is moulded: the walker's space finds its bodies under `indoors`. */
export type Stands = { indoors: Indoors };

/** Bodies a part knows only once it is built, for the walker's space. */
export function standing(bodies: readonly Body[]) {
	const own = solidsOf(bodies);
	return { floor: () => null, free: () => null, solids: () => own } satisfies Indoors;
}

export class Moulds implements Stands {
	private readonly waiting: Mould[];
	private readonly bodies: Body[] = [];
	private readonly done: string[] = [];
	private own: Solids | null = null;

	constructor(
		list: readonly Mould[],
		private readonly land: HeightAt
	) {
		this.waiting = [...list];
	}

	/** Told of every frame: cuts one thing at most, or all that are near for a film's cut (dt 0). */
	near({ camera: { position }, above, dt }: Pick<Frame, 'camera' | 'above' | 'dt'>): void {
		if (above > HIGH) return;
		let grown = false;
		while (this.next(position.x, position.z)) {
			grown = true;
			if (dt) break;
		}
		if (grown) this.own = solidsOf(this.bodies);
	}

	private next(x: number, z: number): boolean {
		for (let i = 0; i < this.waiting.length; i++) {
			const { at, reach } = this.waiting[i]!;
			if (Math.hypot(at[0] - x, at[1] - z) > reach + AHEAD) continue;
			const [mould] = this.waiting.splice(i, 1);
			this.bodies.push(...bodiesOfMould(mould!, this.land));
			this.done.push(mould!.name);
			return true;
		}
		return false;
	}

	/** For the walker's space, as a part's Indoors: no floor of its own, only what stands. */
	readonly indoors: Indoors = {
		floor: () => null,
		free: () => null,
		solids: () => this.own,
		moulded: this.done
	};
}
