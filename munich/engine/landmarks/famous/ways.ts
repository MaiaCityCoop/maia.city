// The ways into the courts of the famous buildings, from the street inwards. The models have the
// openings; here a walker is told of them, because the map draws these houses as solid walls and
// the search for gateways leaves a house with a model of its own alone.
import type { V2 } from '../kit/clay';
import { onMap, type Way } from '../kit/fort';

/** Where the middle of the Justizpalast is, and how far the house is turned. */
const JUSTIZ = { x: -805, z: -343, turn: 0.44138 } as const;
const inJustiz = (x: number, z: number): V2 => {
	const [c, s] = [Math.cos(JUSTIZ.turn), Math.sin(JUSTIZ.turn)];
	return [JUSTIZ.x + x * c - z * s, JUSTIZ.z + x * s + z * c];
};

/** The front of the state library; metres along it from its middle, and out over the street. */
const inLibrary = (x: number, z: number): V2 =>
	onMap(
		[
			[366.3, -1195.7],
			[320.4, -1050.7]
		],
		x + 76.05,
		z
	);

const open = (from: V2, to: V2, wide: number): Way => ({ from, to, wide, over: 0.5 });

/** The west front of the Residenz, from north to south. */
const inResidenz = (x: number, z: number): V2 =>
	onMap(
		[
			[173.6, -513.2],
			[154.8, -386.6]
		],
		x,
		z
	);

/** Walls of the two houses on Karlsplatz: the gateways stand where rondell.ts leaves them open. */
const inNorth = (x: number, z: number): V2 =>
	onMap(
		[
			[-648.52, -298.82],
			[-684.19, -257.33]
		],
		x,
		z
	);

export const FAMOUS_WAYS: Record<string, readonly Way[]> = {
	Justizpalast: [
		open(inJustiz(30.7, -30.3), inJustiz(30.8, -15.3), 2.84),
		open(inJustiz(-36.7, -29.7), inJustiz(-36.6, -14.7), 3.49)
	],
	'Alte Akademie': [
		open([-407.22, -265.75], [-411.21, -251.07], 3.33),
		open([-475.06, -266], [-461.32, -261.33], 2.61),
		open([-391.64, -195], [-395.77, -182.72], 3.57)
	],
	Oberpollinger: [open([-509.6, -204.76], [-524.49, -209.83], 2.65)],
	Antikensammlungen: [
		open([-757.35, -849.34], [-766.74, -853.26], 2.8),
		// Behind the back wall a neighbour begins; the map leads on through him where it can.
		open([-775.47, -847.3], [-777.06, -843.53], 2.79),
		open([-819.44, -874.81], [-808.25, -870.22], 2.8)
	],
	Staatsbibliothek: [
		open(inLibrary(-32, -78.5), inLibrary(-32, -59.2), 2.9),
		open(inLibrary(-9.8, -39), inLibrary(9.6, -39), 2.9)
	],
	Glyptothek: [open([-743.28, -1047.51], [-730.58, -1042.12], 3.42)],
	'Residenz Westfront': [open(inResidenz(81.4, 0), inResidenz(81.4, -12.5), 3.4)],
	Ruffinihaus: [open([-178.53, 120.01], [-171.51, 130.02], 2.66)],
	'Rondell Nord': [
		open(inNorth(9.54, 0), inNorth(9.54, -15.6), 3),
		open(inNorth(41.36, 0), inNorth(41.36, -14.96), 2.9)
	],
	'Rondell Süd': [open([-700.39, -162.31], [-697.61, -155.09], 2.66)],
	Gärtnerplatztheater: [open([2.12, 759.51], [2.72, 751.86], 3.03)]
};
