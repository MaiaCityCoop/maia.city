// What everything one can drive is made of: real sizes, weights, engines and tyres. The grip of a tyre is
// set so that the braking distance is the measured one; the gate drives them and compares.
import type { Air } from '../part';
import { type Kind, SIZE } from '../traffic/sim/kinds';

export type Make = {
	/** Two wheels lean into a curve, four are tipped out of it. */
	wheels: 2 | 4;
	length: number;
	width: number;
	height: number;
	/** Metres between the axles. */
	base: number;
	/** Kilograms with whoever drives, and watts at the wheel: at ease and flat out. */
	mass: number;
	power: number;
	full: number;
	/** The strongest pull from standing, m/s². */
	pull: number;
	/** Seconds until the brakes bite. */
	bite: number;
	/** What the tyres hold, as a share of the weight: dry, wet, on snow. */
	grip: readonly [dry: number, wet: number, snow: number];
	/** Square metres the air pushes against, and the share of the weight lost in rolling. */
	face: number;
	rolling: number;
	/** The wheels turn this far, in radians, and this quickly, in seconds. */
	lock: number;
	hand: number;
	/** The driver's eye: metres left of the middle, over the road, before the middle. */
	eye: readonly [left: number, up: number, ahead: number];
	/** Radians the body tips for each m/s²: in a curve, and when braking; swings a second. */
	tip: number;
	dive: number;
	spring: number;
	/** The speed it keeps without a heavy foot: the city's limit, m/s. */
	pace: number;
	back: number;
};
export type MakeName = Kind | 'motorcycle';

const { bus, bike, cargo } = SIZE;

type Car = Exclude<Kind, 'bus' | 'bike' | 'cargo'>;
/**
 * A car: 36 m from 100 km/h on dry asphalt, about 52 m on wet, 30 m from 50 km/h on snow. The
 * driver sits as far behind the front axle as in the real one.
 */
function car(
	kind: Car,
	mass: number,
	watts: number,
	eye: number,
	face: number,
	behind = 1.4
): Make {
	const { length, width, height, base, nose } = SIZE[kind];
	return {
		wheels: 4,
		length,
		width,
		height,
		base,
		mass,
		power: watts * 0.57,
		full: watts,
		pull: 4.2,
		bite: 0.06,
		grip: [1.13, 0.78, 0.335],
		face,
		rolling: 0.011,
		lock: 0.62,
		hand: 0.16,
		eye: [0.36, eye, length / 2 - nose - behind],
		tip: 0.0055 + 0.0022 * eye,
		dive: 0.0042,
		spring: 1.45,
		pace: 50 / 3.6,
		back: 4
	};
}

/** A bicycle: both brakes together give 5.1 m/s²; harder, and the rider goes over the bars. */
const cycle = (size: typeof bike, mass: number, ahead: number): Make => ({
	wheels: 2,
	length: size.length,
	width: size.width,
	height: size.height,
	base: size.base,
	mass,
	power: 130,
	full: 420,
	pull: 1.5,
	bite: 0.08,
	grip: [0.54, 0.38, 0.2],
	face: 0.5,
	rolling: 0.006,
	lock: 0.75,
	hand: 0.2,
	eye: [0, 1.62, ahead],
	tip: 0,
	dive: 0,
	spring: 2.6,
	pace: 25 / 3.6,
	back: 0.7
});

export const MAKES: Record<MakeName, Make> = {
	compact: car('compact', 1450, 96e3, 1.2, 0.62),
	estate: car('estate', 1650, 120e3, 1.19, 0.64),
	suv: car('suv', 1900, 135e3, 1.43, 0.85),
	saloon: car('saloon', 1850, 190e3, 1.17, 0.53),
	van: car('van', 2500, 105e3, 1.78, 1.6, 0.95),
	// A twelve-metre city bus. No published stop was found: the rules ask for 5 m/s² at least.
	bus: {
		wheels: 4,
		length: bus.length,
		width: bus.width,
		height: bus.height,
		base: bus.base,
		mass: 14e3,
		power: 150e3,
		full: 210e3,
		pull: 1.3,
		bite: 0.18,
		grip: [0.6, 0.48, 0.27],
		face: 5.5,
		rolling: 0.008,
		lock: 0.78,
		hand: 0.3,
		eye: [0.62, 1.95, 5.1],
		tip: 0.01,
		dive: 0.0035,
		spring: 0.95,
		pace: 50 / 3.6,
		back: 2
	},
	// A big touring motorcycle: 40 m from 100 km/h.
	motorcycle: {
		wheels: 2,
		length: 2.2,
		width: 0.9,
		height: 1.45,
		base: 1.51,
		mass: 330,
		power: 24e3,
		full: 75e3,
		pull: 5.5,
		bite: 0.1,
		grip: [1.05, 0.72, 0.22],
		face: 0.6,
		rolling: 0.015,
		lock: 0.6,
		hand: 0.2,
		eye: [0, 1.52, -0.12],
		tip: 0,
		dive: 0.0062,
		spring: 1.7,
		pace: 50 / 3.6,
		back: 0.8
	},
	bike: cycle(bike, 93, -0.13),
	cargo: cycle(cargo, 125, -0.51)
};

/** What the tyres hold now: water first, then snow lies on it. */
export function gripOf(make: Make, air: Pick<Air, 'wet' | 'snow'>): number {
	const [dry, wet, snow] = make.grip;
	const damp = dry + (wet - dry) * Math.min(air.wet, 1);
	return damp + (snow - damp) * Math.min(air.snow * 1.4, 1);
}
