// The trees of the lake in a city that comes as one goes. They are the same trees as in trees.ts, but
// drawn with the models and the pictures the city has already (plants/lent.ts): all the lake brings
// is where they stand, and the weeping willows, which nobody else has.
import { type BufferAttribute, Group, type Mesh } from 'three';
import type { Season } from '../../../film/types';
import type { Frame, Part } from '../../part';
import { Cells } from '../../plants/cells';
import type { Lent } from '../../plants/lent';
import { Litter } from '../../plants/litter';
import type { Model } from '../../plants/model';
import { Pictures } from '../../plants/pictures';
import { plants } from '../../plants/shade';
import { attributesOf, Stand, type Standing } from '../../plants/stand';
import { letGo } from '../../render/once';
import { pause } from '../../render/queue';
import type { LakeKit } from '../parts';
import { treesHere } from '../seam';
import { aged, OLD, standing, uOld, WILLOWS } from './trees';
import { dressWillow, growingWillow, willowPicture } from '../../plants/willow';

/** The weeping willows: models of their own, and a sheet of pictures of their own for afar. */
class Willows {
	readonly stand: Stand;
	private readonly pictures: Pictures;

	constructor(
		renderer: LakeKit['renderer'],
		readonly models: Model[],
		private readonly corners: BufferAttribute[][],
		trees: Standing[]
	) {
		this.stand = new Stand(trees, models, corners);
		this.pictures = new Pictures(renderer, models, corners, true);
		aged(this.stand, { uniforms: this.pictures.uniforms });
		// The year turns their leaves; where a corner lies only the card has to know.
		for (const { geometry } of this.stand.group.children as Mesh[])
			if (!geometry.boundingSphere) geometry.computeBoundingSphere();
		for (const [position, hub, normal, , , , index] of corners)
			for (const list of [position, hub, normal, index]) letGo(list!);
		// The models would hold the same lists a second time.
		for (const model of models) {
			const { arrays, index } = model;
			for (const name of ['position', 'hub', 'normal'] as const)
				Object.assign(arrays, { [name]: arrays[name].slice(0, 0) });
			model.index = index.slice(0, 0);
		}
	}

	wear(season: Season): void {
		this.models.forEach((model, i) => {
			dressWillow(model, season);
			for (const n of [3, 4]) this.corners[i]![n]!.needsUpdate = true;
		});
		this.stand.season(season);
		this.pictures.take();
	}

	dispose(): void {
		this.stand.dispose();
		this.pictures.dispose();
	}
}

/** The corners belong to the city: a shape that goes would take them off the card with it. */
function giveBack(stand: Stand): void {
	for (const child of stand.group.children) {
		const { geometry } = child as Mesh;
		if (child.name === 'cards') continue;
		for (const name of ['position', 'hub', 'normal', 'leaf', 'tint', 'sway'])
			geometry.deleteAttribute(name);
		geometry.setIndex(null);
	}
}

/** Grows them, one after the other, and plants them all. */
export function* plantWood(
	{ renderer, height }: LakeKit,
	{ models, first, corners }: Lent
): Generator<unknown, Part> {
	const many = models.length;
	const all = yield* pause(standing(treesHere(), [...first], many));
	const layer = willowPicture(plants.uLeaves.value!);
	const own: Model[] = [];
	for (let i = 0; i < WILLOWS; i++) own.push(yield* pause(yield* growingWillow(i + 1, layer)));
	const [plain, weeping] = [
		all.filter(({ model }) => model < many),
		all.filter(({ model }) => model >= many).map((tree) => ({ ...tree, model: tree.model - many }))
	];
	const stand = yield* pause(new Stand(plain, models as Model[], corners as BufferAttribute[][]));
	aged(stand, { bark: true });
	const willows = yield* pause(new Willows(renderer, own, own.map(attributesOf), weeping));
	const kinds = [...models, ...own] as Model[];
	const litter = yield* pause(new Litter(all, kinds, new Cells(all, 40), height));
	const object = new Group();
	object.name = 'trees';
	object.add(stand.group, willows.stand.group, litter.group);
	litter.group.userData.unmirrored = true;
	let worn: Season | undefined;
	const wear = (season: Season) => {
		worn = season;
		uOld.value.setRGB(...OLD[season]);
		for (const it of [stand, willows, litter])
			if ('season' in it) it.season(season);
			else it.wear(season);
	};
	return {
		layer: 'trees',
		object,
		update(frame: Frame) {
			if (worn !== frame.air.season) wear(frame.air.season);
			for (const it of [stand, willows.stand, litter]) it.update(frame);
		},
		dispose() {
			giveBack(stand);
			for (const it of [stand, willows, litter]) it.dispose();
			for (const { material, customDepthMaterial } of object.children.flatMap(
				({ children }) => children as Mesh[]
			))
				for (const it of [material, customDepthMaterial].flat()) it?.dispose();
		}
	};
}
