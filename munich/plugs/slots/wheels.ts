// A few vehicles standing alone, in the one material and the one batch the whole traffic uses.
import {
	BatchedMesh,
	type BufferGeometry,
	DoubleSide,
	Matrix4,
	MeshDepthMaterial,
	RGBADepthPacking
} from 'three';
import { light } from '../../engine/traffic/drive';
import { Cards, LAMP, vehicleDepth, vehiclePaint } from '../../engine/traffic/look/material';
import { PLATE_COUNT, writePaper } from '../../engine/traffic/look/paper';
import { chance } from '../../engine/traffic/sim/kinds';
import type { Shown } from '../families';
import { alone, once } from './alone';

export type Ride = {
	shape: BufferGeometry;
	/** Metres ahead of the middle and over the ground; `back` faces the other way. */
	ahead?: number;
	up?: number;
	back?: boolean;
	/** Paint, or a rider's shirt. */
	colour: number;
	/** Lamps that burn after dark, and those that always do. */
	dark?: number;
	always?: number;
	/** The number of the board on the sheet, and of the plate. */
	board?: number;
	/** Where heads and rests of the seats show through the glass: height, and ahead. */
	seat?: readonly [number, number];
	steer?: number;
	crank?: number;
};

/** What stands on the boards of the trams while no map is open to tell. */
export const TRAMS = [
	{ line: '19', to: 'Pasing' },
	{ line: '21', to: 'Westfriedhof' },
	{ line: '16', to: 'Romanplatz' },
	{ line: '27', to: 'Petuelring' }
];
const paper = once(() => writePaper(TRAMS));

/** The vehicles look towards +z, as they do in the traffic. */
export function standing(rides: readonly Ride[], seed: number, inside = false): Shown {
	const cards = new Cards(rides.length);
	const paint = vehiclePaint(cards);
	paint.paper.value = paper();
	if (inside) paint.material.side = DoubleSide;
	const count = (of: (g: BufferGeometry) => number) =>
		rides.reduce((sum, r) => sum + of(r.shape), 0);
	const mesh = new BatchedMesh(
		rides.length,
		count((g) => g.attributes.position!.count),
		count((g) => g.index!.count),
		paint.material
	);
	mesh.customDepthMaterial = vehicleDepth(
		cards,
		new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
	);
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.frustumCulled = mesh.sortObjects = false;
	const at = new Matrix4();
	rides.forEach((r, i) => {
		mesh.addInstance(mesh.addGeometry(r.shape));
		r.shape.dispose();
		at.makeRotationY(r.back ? Math.PI : 0).setPosition(0, r.up ?? 0, r.ahead ?? 0);
		mesh.setMatrixAt(i, at);
		const share = (seed * 0.618034 + i * 0.381966) % 1;
		const [high, along] = r.seat ?? [0, 0];
		cards.data.set(
			[
				...[...light(r.colour), r.always ?? 0],
				...[0, r.steer ?? 0, r.crank ?? 0, share],
				...[r.board ?? 0, Math.floor(chance(seed, 55) * PLATE_COUNT), high, along]
			],
			cards.at(i)
		);
	});
	return alone(
		[mesh],
		{
			update({ air }) {
				paint.lamps.value = 2.2 + 1.8 * (1 - air.night);
				rides.forEach((r, i) => {
					const on = air.night > 0.3 ? (r.dark ?? LAMP.low) : 0;
					cards.data[cards.at(i) + 3] = on | (r.always ?? 0);
				});
				cards.texture.needsUpdate = true;
			},
			dispose() {
				mesh.dispose();
				cards.texture.dispose();
				paint.material.dispose();
			}
		},
		[...cards.data.slice(0, cards.at(rides.length))]
	);
}
