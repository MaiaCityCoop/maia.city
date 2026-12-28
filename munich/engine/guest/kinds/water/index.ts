// The Kleinhesseloher See as somebody meets it who wants to get on the water: which boats of the
// hire take a guest, which one may take oneself, and where one can land.
import { HIRE } from '../../../lake/place';
import { pause } from '../../../render/queue';
import { pedalo } from '../pedalo';
import { rowboat } from '../rowboat';
import { type Berth, Lake } from './afloat';
import { Pilot } from './pilot';
import { banking, banks, berth, type Landing } from './shore';

/** A place at the hire, as play/boats/lake/berths.ts and HIRE.moorings tell it. */
export type Mooring = {
	x: number;
	z: number;
	yaw: number;
	kind?: 'row' | 'pedal';
	/** Whether its stern is at the planks. Left out: it is. */
	stern?: boolean;
	/** Whether somebody sits in it who takes guests. Left out: in every third boat of a kind. */
	crew?: boolean;
};

const plain = (): Mooring[] => HIRE.moorings.map(({ x, z, turn }) => ({ x, z, yaw: turn }));

let known: Landing[] | undefined;

/** Whether a boat that is pushed off straight from its berth meets another one there. */
function hemmed(m: Mooring, all: readonly Mooring[]): boolean {
	const way = m.stern === false ? -1 : 1;
	return [2.6, 5.2].some((d) => {
		const [x, z] = [m.x + Math.sin(m.yaw) * way * d, m.z - Math.cos(m.yaw) * way * d];
		return all.some((o) => o !== m && Math.hypot(o.x - x, o.z - z) < 2.4);
	});
}

/** Whether somebody sits in the boat of each berth and takes guests. */
export function crewed(moorings: readonly Mooring[]): boolean[] {
	const count = { row: 0, pedal: 0 };
	return moorings.map((m) => {
		if (m.crew !== undefined) return m.crew;
		return !hemmed(m, moorings) && count[m.kind ?? 'row']++ % 3 === 0;
	});
}

const widest = () => Math.max(rowboat.wide, pedalo.wide);
/** Finds the landings and the way over the lake to each of them, one after the other. */
export function* surveyed(moorings: readonly Mooring[]): Generator<void, void> {
	known ??= yield* pause(yield* banking(widest()));
	const pilot = new Pilot();
	for (const to of known) yield* pause(yield* pilot.learns(to));
	const crews = crewed(moorings);
	for (const [i, { stern = true, ...m }] of moorings.entries())
		if (crews[i]) yield* pause(yield* pilot.learns(berth(m, stern)));
}

/** `all` is whether boats without a crew are in it too; see own.ts for a finer way to row those. */
export function lakeOf(moorings: readonly Mooring[] = plain(), all = true): Lake {
	const crews = crewed(moorings);
	const berths = moorings
		.map(({ x, z, yaw, kind = 'row', stern = true }, no): Berth => {
			const hull = kind === 'row' ? rowboat : pedalo;
			return { x, z, yaw, stern, crew: crews[no]!, hull, no };
		})
		.filter((b) => all || b.crew);
	known ??= banks(widest());
	return new Lake(berths, known, (b) => berth(b, b.stern));
}
