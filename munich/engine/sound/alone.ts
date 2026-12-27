// One source by itself, in still air and near the ear: for whoever looks at the city's sounds one
// after the other, and for the gate that holds their loudness against what is known.
import { render, type Score, type Taken } from './render';
import { GROUNDS, type Heard } from './rows';
import { quiet } from './scene';
import { type Source, Teller } from './sources';

type Row = Partial<Omit<Source, 'kind'>>;
const asphalt = GROUNDS.indexOf('asphalt');

/** Each kind as its row in rows.ts means it: this fast, this many, on this ground. */
export const TYPICAL: Record<Heard, (time: number) => Row> = {
	step: (t) => ({ a: 0.95, b: 0.95 * t }),
	case: (t) => ({ a: 1.3, b: 1.3 * t, c: GROUNDS.indexOf('setts') }),
	tram: (t) => ({ a: 8.3, e: 500 + 8.3 * t }),
	car: (t) => ({ a: 8.3, d: asphalt, e: 1, f: 8.3 * t }),
	bus: (t) => ({ a: 8.3, d: asphalt, e: 3, f: 8.3 * t }),
	bike: (t) => ({ a: 5, d: asphalt, e: 0, f: 5 * t }),
	train: (t) => ({ a: 15, e: 500 + 15 * t }),
	lap: () => ({ a: 0.5 }),
	oar: (t) => ({ a: 0.37, b: 0.37 * t }),
	wood: () => ({ a: 0.6 }),
	fall: () => ({ a: 1 }),
	fountain: () => ({ a: 1 }),
	murmur: () => ({ a: 10, b: 0.5 }),
	table: () => ({ a: 8 }),
	sparrow: () => ({ a: 3 }),
	swift: () => ({ a: 3 }),
	goose: () => ({ a: 3 }),
	duck: () => ({ a: 3 }),
	pigeon: () => ({ a: 3 }),
	dog: () => ({ a: 2 }),
	thunder: (t) => ({ a: t, b: 2 }),
	drip: () => ({ a: 0.6, b: 1 }),
	bell: () => ({}),
	blackbird: () => ({ a: 1 })
};
/** The bell that is struck when one asks for a bell: every four seconds, a note near b flat. */
const TOLL = { id: 5, hz: 233, long: 13, strikes: [0.2, 4.2, 8.2, 12.2] };

/** `more` changes the source second by second; the ears are not allowed to get used to it. */
export function aloneAt(kind: Heard, more: (time: number) => Row = () => ({}), lasts = 6): Score {
	const teller = new Teller();
	return {
		about: `${kind}, alone, one metre away`,
		lasts,
		at(time) {
			const scene = { ...quiet(), hum: -40, wind: 0.01, time };
			teller.begin();
			const at = { x: 0, y: scene.above, z: -1 };
			teller.say({ kind, id: 5, ...at, ...TYPICAL[kind](time), ...more(time) }, scene);
			if (kind === 'bell') teller.tolls = [TOLL];
			const word = teller.word(scene);
			word.scene.ear = -20;
			return word;
		}
	};
}

/** A kind of sound to listen to, without a room around it; `near` is true to loudness, 1 is 94 dB. */
export const heardAlone = (kind: Heard, seconds = 6, rate = 48000): Taken =>
	render(aloneAt(kind), { seconds, rate, echo: false });
