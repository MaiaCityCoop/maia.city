// The boats one can hire at the Kleinhesseloher See, on dry land so that one sees their lines.
import { Color, Matrix4 } from 'three';
import { bottomOf, PLASTIC, ROWERS } from '../../engine/play/boats/lake/boats';
import { Flotilla } from '../../engine/play/boats/look/flotilla';
import { DRAFT } from '../../engine/play/boats/model/lines';
import { LOCK, lockX } from '../../engine/play/boats/model/rowboat';
import { AXLE, TILLER } from '../../engine/play/boats/model/pedalboat';
import type { Family } from '../families';
import { alone, ask } from './alone';

export type Boat = {
	model: string;
	/** Bottom paint of a rowing boat or deck of a pedal boat, and the hull under the deck. */
	paint: string;
	second: string;
	/** Painted on the bow. Below 1 the seed picks one of the hire's own boats, paint and all. */
	number: number;
	/** Radians the oars are swung outwards, or how far the pedals are turned. */
	swing: number;
	/** Metres from which a boat is drawn: past 26 m in its plain model. */
	away: number;
};
type RGB = readonly number[];
const hex = ([r, g, b]: RGB) => `#${new Color(r, g, b).getHexString()}`;
const rgb = (colour: string): RGB => new Color(colour).toArray();

/** An oar in its rowlock, blade out over the side: along +x for the model, turned for the boat. */
function oarAt(side: 1 | -1, swing: number, keel: number): Matrix4 {
	const out = new Matrix4().makeTranslation(side * lockX(), LOCK.y + keel, LOCK.z);
	const turn = new Matrix4().makeRotationY(side > 0 ? -swing : Math.PI + swing);
	return out.multiply(turn).multiply(new Matrix4().makeRotationZ(-0.16));
}

/** The hire's own colours for a number, if the row leaves the choice to the seed. */
function choose(boat: Boat, seed: number): { no: number; paint: RGB; second: RGB } {
	if (boat.number >= 1)
		return { no: boat.number, paint: rgb(boat.paint), second: rgb(boat.second) };
	if (boat.model === 'pedal') {
		const { no, deck, hull } = PLASTIC[(seed * 5 + 2) % PLASTIC.length]!;
		return { no, paint: deck, second: hull };
	}
	const no = ROWERS[(seed - 1) % ROWERS.length]!;
	return { no, paint: bottomOf(no), second: [0, 0, 0] };
}

export const boats: Family<Boat> = {
	name: 'lake.boat',
	version: 1,
	about: {
		family: 'boats',
		grown: 'all',
		from: 'lines of the hull at any place of its length, planks laid over them, oars, benches, cranks and tiller (engine/play/boats/model/), paint and number from the hire’s list',
		lacks:
			'length, beam and draught are constants in model/lines.ts and model/pedalboat.ts, and the physics floats on the same lines, so they have no slider yet; the numbers on the bow are written with the browser’s typeface'
	},
	says: 'In: which boat, paint, number, oars. Out: a body in the one batch of all boats of the lake, and for a rowing boat a lid that keeps the water out.',
	own: {
		row: {
			...{ model: 'row', paint: hex(bottomOf(1)), second: '#000000' },
			...{ number: 0, swing: 0.25, away: 6 }
		},
		pedal: {
			...{ model: 'pedal', paint: hex(PLASTIC[0]!.deck), second: hex(PLASTIC[0]!.hull) },
			...{ number: 0, swing: 0.6, away: 6 }
		}
	},
	limits: {
		model: { words: ['row', 'pedal'] },
		...{ paint: 'colour', second: 'colour', number: [0, 99] },
		...{ swing: [-0.9, 6.2832], away: [0, 890] }
	},
	wrong: ({ number }) => (Number.isInteger(number) ? [] : ['a boat has a whole number']),
	most: { calls: 3, triangles: 60_000, mb: 8 },
	cost: (boat, key) => ask(boats.show!(boat, 1, key)),
	show(boat, seed) {
		const flotilla = new Flotilla(4, 1);
		const { no, paint, second } = choose(boat, seed);
		const pedal = boat.model === 'pedal';
		// It floats at 0, so on land its keel has to be lifted by what lies under water.
		const keel = pedal ? 0.16 : DRAFT;
		const own = (seed * 0.618) % 1;
		const at = new Matrix4().makeTranslation(0, keel, 0);
		const parts: [number, Matrix4][] = [
			[flotilla.add(pedal ? 'pedal' : 'row', paint, no, second, own), at]
		];
		if (pedal) {
			const crank = new Matrix4().makeTranslation(0, AXLE.y + keel, AXLE.z);
			parts.push([flotilla.add('cranks'), crank.multiply(new Matrix4().makeRotationX(boat.swing))]);
			const lever = new Matrix4().makeTranslation(0, TILLER.y + keel, TILLER.z);
			parts.push([flotilla.add('tiller'), lever]);
		} else
			for (const side of [1, -1] as const)
				parts.push([
					flotilla.add('oar', [0, 0, 0], 0, [0, 0, 0], own),
					oarAt(side, boat.swing, keel)
				]);
		const lie = () => {
			for (const [id, where] of parts) flotilla.put(id, where, boat.away);
			if (!pedal) flotilla.cover(at);
			flotilla.done();
		};
		// It lies there from the start, so that a camera can frame it before the first picture.
		lie();
		return alone(
			[flotilla.object],
			{
				update: lie,
				dispose: () => flotilla.dispose()
			},
			{ no, paint, second, own }
		);
	}
};
