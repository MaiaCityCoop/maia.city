// The Monopteros, 1836, by Leo von Klenze: ten Ionic columns in a ring under a flat copper dome,
// on a hill heaped up for it. Ring, columns and heights are the map's.
import type { Clay, V2 } from '../../landmarks/kit/clay';
import { wheel } from '../../landmarks/kit/classic';
import { box, cap, cornice, lathe, moulding } from '../../landmarks/kit/shapes';
import { COPPER, dim, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { HILL } from '../hill';
import { round, steps } from './kit';

const LIME = skin('plain', 0xd2c8b0);
const RED = skin('plain', 0x9c5a41);
const [RING, HIGH, FLOOR] = [4.93, 9.6, 1.25];

/** Base, fluted shaft that swells a little, and a capital whose two scrolls look in and out. */
function ionic(c: Clay): void {
	const r = 0.43;
	const shaft: V2[] = [
		[r * 1.42, 0],
		[r * 1.42, 0.12],
		[r * 1.2, 0.2],
		[r * 1.32, 0.32],
		[r * 1.02, 0.44],
		[r, 0.6],
		[r * 0.97, HIGH * 0.45],
		[r * 0.84, HIGH - 0.75],
		[r * 0.95, HIGH - 0.66]
	];
	lathe(c, shaft, LIME, { sides: c.detail ? 20 : 7 });
	box(c, [0, HIGH - 0.18, 0], [1.02, 0.18, 1.02], LIME, 'none');
	if (!c.detail) return;
	box(c, [0, HIGH - 0.62, 0], [0.8, 0.44, 0.86], LIME, 'none');
	for (const s of [-1, 1]) wheel(c, [s * 0.44, HIGH - 0.52, 0], 0.24, 0.94, LIME, 14);
	// Flutes: thin shaded lines the light falls into.
	for (let k = 0; k < 20; k++) {
		const a = (k / 20) * Math.PI * 2;
		c.at(Math.sin(a) * r, 0, Math.cos(a) * r, -a, () =>
			box(c, [0, 0.8, -0.03], [0.05, HIGH - 1.9, 0.07], dim(LIME, 0.62), 'n up down')
		);
	}
}

/** The steps, the floor and the ten columns on it. */
function floorAndColumns(c: Clay): void {
	const floor = round(0, 0, 5.6, 36);
	cap(c, floor, FLOOR, LIME);
	moulding(
		c,
		floor,
		FLOOR - 0.45,
		[
			[0.12, -1.6],
			[0.12, 0.3],
			[0, 0.45]
		],
		LIME
	);
	steps(c, round(0, 0, 5.72, 36), FLOOR - 0.45, 3, LIME);
	for (let k = 0; k < 10; k++) {
		const a = ((14 + k * 36) * Math.PI) / 180;
		c.at(Math.cos(a) * RING, FLOOR, Math.sin(a) * RING, a - Math.PI / 2, () => ionic(c));
	}
}

/** The ring of stone the columns carry, with its painted band. */
function beamRing(c: Clay, top: number, sides: number): void {
	const beam: V2[] = [
		[4.45, top],
		[5.4, top],
		[5.4, top + 0.62],
		[5.46, top + 0.66],
		[5.36, top + 0.72],
		[5.36, top + 1.3],
		[5.95, top + 1.55],
		[6.05, top + 1.8],
		[5.8, top + 1.95]
	];
	lathe(c, beam, LIME, { sides });
	// Painted band, as Klenze wanted his Greeks: red ground behind the ornament.
	lathe(
		c,
		[
			[5.375, top + 0.8],
			[5.375, top + 1.2]
		],
		RED,
		{ sides }
	);
	lathe(
		c,
		[
			[4.45, top + 1.4],
			[4.45, top]
		],
		dim(LIME, 0.75),
		{ sides }
	);
}

/** The copper dome with its cone, and the shell one sees from below. */
function domeOver(c: Clay, top: number, sides: number): void {
	const dome: V2[] = [
		[5.8, top + 1.95],
		[5.3, top + 2.05],
		[4.9, top + 2.7],
		[4, top + 3.5],
		[2.6, top + 4.15],
		[1.1, top + 4.5],
		[0, top + 4.55]
	];
	lathe(c, dome, COPPER, { sides });
	// From below one sees a coffered shell and not the sky.
	lathe(
		c,
		[
			[0, top + 3.6],
			[2.6, top + 3.1],
			[4, top + 2.3],
			[4.45, top + 1.4]
		],
		skin('plain', 0xf2ead6),
		{ sides }
	);
	const cone: V2[] = [
		[0.5, top + 4.5],
		[0.34, top + 4.75],
		[0.42, top + 5],
		[0.3, top + 5.5],
		[0, top + 5.8]
	];
	lathe(c, cone, COPPER, { sides: 8 });
}

export const monopteros: Model = {
	name: 'Monopteros',
	at: HILL.at as V2,
	reach: 7.5,
	near: 90,
	make(c, ground) {
		const y = ground(...HILL.at) + HILL.high;
		c.flood = { ground: y, reach: 26, level: 0.95 };
		c.at(HILL.at[0], y, HILL.at[1], 0, () => {
			floorAndColumns(c);
			const sides = c.detail ? 48 : 20;
			beamRing(c, FLOOR + HIGH, sides);
			domeOver(c, FLOOR + HIGH, sides);
			moulding(c, round(0, 0, 0.9, 16), FLOOR, cornice(0.05, 0.9), LIME);
			cap(c, round(0, 0, 0.95, 16), FLOOR + 0.9, LIME);
		});
	}
};
