// What stands along the water: the bridges over the Isar, and the buildings one knows from the
// river, the Eisbach and the English Garden. Like the landmarks each is moulded twice, once for
// whoever stands before it and once for the skyline, and only one of the two is ever drawn.
import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pt } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { nearby } from '../landmarks/detail';
import { Clay } from '../landmarks/kit/clay';
import { masonry } from '../landmarks/material';
import type { Model } from '../landmarks/models/model';
import type { Frame } from '../part';
import type { Build } from '../parts';
import { BRIDGES } from './bridges';
import { mould, siteOf, streetOf } from './bridges/raise';
import { bareOf } from './decks';
import { MOUTH, mouth } from './eisbach';
import { hillGrass, hillShape } from './hill';
import { HOUSES } from './houses';
import { paving } from './paving';

type Pair = { place: Pick<Model, 'name' | 'at' | 'reach' | 'near'>; near: Mesh; far: Mesh };

/** The mapped tracks of the trams, in metres from Marienplatz. */
export function tramsOf({ meta, arrays }: { meta: unknown; arrays: Arrays }): Pt[][] {
	const { kinds } = meta as { kinds: string[] };
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const tram = kinds.indexOf('rail-tram');
	const out: Pt[][] = [];
	for (let i = 0, at = 0; i < info.length; i += 5) {
		const n = info[i + 4]!;
		if (info[i] === tram)
			out.push(
				Array.from(
					{ length: n },
					(_, k): Pt => [points[(at + k) * 2]! / 100, points[(at + k) * 2 + 1]! / 100]
				)
			);
		at += n;
	}
	return out;
}

const meshOf = (name: string, geometry: BufferGeometry, material: Material): Mesh => {
	const mesh = new Mesh(geometry, material);
	mesh.name = name;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
};

/** After midnight most of the city's floodlights are off. */
const flood = (hour: number, night: number) => night * (hour > 0.5 && hour < 5 ? 0.35 : 1);

export const buildRiverside: Build = ({ baked, height: stood, renderer }) => {
	const height = bareOf(stood);
	const { material, lamps, texture } = masonry(renderer);
	const object = new Group();
	object.name = 'riverside';
	const pairs: Pair[] = [];
	const add = (place: Pair['place'], shape: (detail: 0 | 1) => BufferGeometry) => {
		const near = meshOf(`${place.name} near`, shape(1), material);
		const far = meshOf(`${place.name} far`, shape(0), material);
		object.add(near, far);
		pairs.push({ place, near, far });
	};
	const trams = tramsOf(baked.streets);
	const streets = BRIDGES.map((bridge) => {
		const site = siteOf(bridge, height);
		const { from, to } = site.laid.deck;
		const at: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const reach = Math.hypot(site.long, site.wide) / 2;
		add({ name: bridge.name, at, reach }, (detail) => mould(bridge, site, detail));
		return streetOf(bridge, site, trams);
	});
	add({ name: 'Eisbach mouth', at: MOUTH[0] as Pt, reach: 14 }, (detail) =>
		mouth(height, detail).geometry()
	);
	for (const house of HOUSES)
		add(house, (detail) => {
			const clay = new Clay(detail);
			house.make(clay, height);
			return clay.geometry();
		});
	const deck = paving();
	const street = meshOf('streets on bridges', mergeGeometries(streets), deck);
	street.castShadow = false;
	object.add(street);
	for (const g of streets) g.dispose();
	const grass = hillGrass();
	const hill = meshOf('hill of the Monopteros', hillShape(height), grass);
	object.add(hill);
	return {
		layer: 'facades',
		object,
		update({ camera, air, quality }: Frame) {
			lamps.uHour.value = air.hour;
			lamps.uFlood.value = flood(air.hour, air.night);
			for (const { place, near, far } of pairs) {
				near.visible = nearby(camera.position, place as Model, quality);
				far.visible = !near.visible;
			}
		},
		dispose() {
			for (const { near, far } of pairs) {
				near.geometry.dispose();
				far.geometry.dispose();
			}
			for (const mesh of [street, hill]) mesh.geometry.dispose();
			grass.dispose();
			deck.dispose();
			material.dispose();
			texture.dispose();
		}
	};
};
