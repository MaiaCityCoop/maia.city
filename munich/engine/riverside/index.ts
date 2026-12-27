// What stands along the water: the bridges over the Isar, and the buildings one knows from the
// river, the Eisbach and the English Garden. Like the landmarks each is moulded twice, once for
// whoever stands before it and once for the skyline, and only one of the two is ever drawn.
import { Group, Mesh, type BufferGeometry, type Material, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { nearby } from '../landmarks/detail';
import { mouldsOf, shapeOf } from '../landmarks/bodies';
import { masonry } from '../landmarks/material';
import type { Model } from '../landmarks/models/model';
import { Moulds, type Stands } from '../mould';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { BRIDGES } from './bridges';
import { bridgeMoulds } from './bridges/bodies';
import { mould, siteOf, streetOf } from './bridges/raise';
import { falling, veil, wehrsteg } from './bridges/weir';
import { bareOf, deckOf } from './decks';
import { hillGrass, hillShape } from './hill';
import { HOUSES } from './houses';
import { paving } from './paving';
import { whenWet } from './wet';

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

/** The part, and the lawn of its hill, for whoever makes grass grow: `meadow.onGreen(turf, '1.0')`. */
export type Riverside = Part & Stands & { turf: MeshStandardMaterial };

type Shape = (detail: 0 | 1) => BufferGeometry;
/** Every model with its two details; those that ask the river can be moulded a second time. */
class Models {
	readonly group = new Group();
	private readonly pairs: (Pair & { shape: Shape; wet: boolean })[] = [];
	constructor(private readonly material: Material) {}

	add(place: Pair['place'], shape: Shape, wet = false): void {
		const near = meshOf(`${place.name} near`, shape(1), this.material);
		const far = meshOf(`${place.name} far`, shape(0), this.material);
		this.group.add(near, far);
		this.pairs.push({ place, near, far, shape, wet });
	}
	again(): void {
		for (const { near, far, shape, wet } of this.pairs) {
			if (!wet) continue;
			this.drop(near, far);
			near.geometry = shape(1);
			far.geometry = shape(0);
		}
	}
	/** The shape a thing is drawn with close by. */
	drawn = (name: string) => this.pairs.find(({ place }) => place.name === name)?.near.geometry;
	look({ camera, quality }: Frame): void {
		for (const { place, near, far } of this.pairs) {
			near.visible = nearby(camera.position, place as Model, quality);
			far.visible = !near.visible;
		}
	}
	private drop(...meshes: Mesh[]): void {
		for (const mesh of meshes) mesh.geometry.dispose();
	}
	dispose(): void {
		for (const { near, far } of this.pairs) this.drop(near, far);
	}
}

function raise(models: Models, height: HeightAt): void {
	for (const bridge of BRIDGES) {
		const { from, to, wide } = deckOf(bridge.name);
		const at: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const reach = Math.hypot(to[0] - from[0], to[1] - from[1], wide) / 2;
		const shape: Shape = (detail) => mould(bridge, siteOf(bridge, height), detail);
		models.add({ name: bridge.name, at, reach }, shape, true);
	}
	for (const house of HOUSES) models.add(house, (detail) => shapeOf(house, detail, height));
}

function streetsOn(height: HeightAt, trams: readonly Pt[][]): BufferGeometry {
	const streets = BRIDGES.map((bridge) => streetOf(bridge, siteOf(bridge, height), trams));
	const all = mergeGeometries(streets);
	for (const g of streets) g.dispose();
	return all;
}

export const buildRiverside = ({ baked, height: stood, renderer }: Kit): Riverside => {
	const height = bareOf(stood);
	const { material, lamps, texture } = masonry(renderer);
	const models = new Models(material);
	raise(models, height);
	const own = [
		...mouldsOf(HOUSES, height, ({ name }) => models.drawn(name)),
		...bridgeMoulds(height, models.drawn)
	];
	const bodies = new Moulds(own, stood);
	const [deck, water, turf] = [paving(), falling(), hillGrass()];
	const street = meshOf('streets on bridges', streetsOn(height, tramsOf(baked.streets)), deck);
	const weir = meshOf('water on the weir', veil(siteOf(wehrsteg, height)), water);
	const hill = meshOf('hill of the Monopteros', hillShape(height), turf);
	street.castShadow = weir.castShadow = false;
	const object = new Group();
	object.name = 'riverside';
	object.add(models.group, street, weir, hill);
	const settle = whenWet(() => {
		models.again();
		weir.geometry.dispose();
		weir.geometry = veil(siteOf(wehrsteg, height));
	});
	return {
		layer: 'facades',
		object,
		turf,
		indoors: bodies.indoors,
		update(frame: Frame) {
			settle();
			lamps.uHour.value = frame.air.hour;
			lamps.uFlood.value = flood(frame.air.hour, frame.air.night);
			models.look(frame);
			bodies.near(frame);
		},
		dispose() {
			models.dispose();
			for (const mesh of [street, hill, weir]) mesh.geometry.dispose();
			for (const one of [water, turf, deck, material, texture]) one.dispose();
		}
	};
};
