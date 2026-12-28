// The gorge around the standing wave: bridge, walls, kerbs, deck, trodden banks, and the wood that
// closes over the water. All of it is grown when the place is built, in four draw calls, and it
// stands still but for the leaves.
import {
	type BufferGeometry,
	type DataArrayTexture,
	Group,
	type Material,
	Mesh,
	type Scene,
	Vector3
} from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import type { EisbachBuild } from '..';
import type { Frame, Part } from '../../part';
import { made } from '../../render/queue';
import { WAVE, ZERO } from '../plan';
import { barkMaterial } from './bark';
import { lidOf } from './bridge';
import { Foliage, LEAFY } from './cards';
import { farHouses } from './far';
import { foliage } from './foliage';
import { grits, gritTexture } from './grit';
import { ground, groundMaterial } from './ground';
import { type Grown, growing } from './grow';
import { type Leaves, leavesOf } from './leaves';
import { geometryOf } from './made';
import { drawing } from './sheet';
import { stone, stoneMaterial } from './stone';

/** Fallen leaves on the ground, how bright they are, and on ledges, through the year. */
const FALLEN: Record<Season, [share: number, bright: number, ledges: number]> = {
	spring: [0.45, 0.05, 0],
	summer: [0.4, 0, 0.05],
	autumn: [0.92, 1, 1],
	winter: [0.66, 0.25, 0.4]
};

export type Gorge = Pick<Grown, 'cards' | 'canopy'> & {
	wood: BufferGeometry;
	solid: BufferGeometry;
	earth: BufferGeometry;
};

/** Everything that needs no graphics card, so that a test can count it. `land` is the city's, where
 * one stands around it. */
export function growGorge(land: HeightAt | null = null): Gorge {
	const { wood, solid, earth, ...more } = made(growing(land && lidOf(land)));
	return { ...more, wood: geometryOf(wood), solid: geometryOf(solid), earth: geometryOf(earth) };
}

function still(name: string, geometry: BufferGeometry, material: Material, casts: boolean): Mesh {
	const mesh = new Mesh(geometry, material);
	mesh.name = name;
	mesh.castShadow = casts;
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
}

/** Only thick wood throws shadows. In the city's map of heights, seen from straight above, it is
 * left out altogether: there one limb would count as a roof three metres wide. */
function thin(wood: Mesh): void {
	const { geometry } = wood;
	const { thick } = geometry.userData as { thick: number };
	let shown = Number.POSITIVE_INFINITY;
	wood.onBeforeShadow = (_r, _o, _c, lamp) => {
		shown = geometry.drawRange.count;
		geometry.setDrawRange(0, lamp.matrixWorld.elements[9]! > 0.999 ? 0 : thick);
	};
	wood.onAfterShadow = () => geometry.setDrawRange(0, shown);
}

/** The city brings the real houses; where it stands, the plain ones are not needed. */
const cityStands = (scene: Scene) =>
	scene.children.some((o) => ['map', 'faces', 'landmarks', 'riverside'].includes(o.name));

/** What the place is made of once everything is grown and drawn. */
export type Makings = {
	sheet: DataArrayTexture;
	grit: DataArrayTexture;
	leaves: Leaves;
	shapes: Pick<Gorge, 'wood' | 'solid' | 'earth'>;
	/** The leaves of another season. In a small city they are grown beside the page, and the old ones
	 * hang on until then. */
	turns(season: Season, wear: (leaves: Leaves) => void): void;
	/** Whether the real houses are left to the city. */
	inCity(): boolean;
};

export function placed(it: Makings, first: Season): Part {
	// Only what is asked for later is held on to: the leaves and the shapes are on the card soon.
	const { sheet, grit, shapes, inCity, turns } = it;
	foliage.uSheet.value = ground.uSheet.value = sheet;
	stone.uGrit.value = grit;
	const materials = [stoneMaterial(), barkMaterial(), groundMaterial()] as const;
	const cards = new Foliage(it.leaves);
	const wood = still('wood', shapes.wood, materials[1], true);
	thin(wood);
	const solid = still('built', shapes.solid, materials[0], true);
	const earth = still('earth', shapes.earth, materials[2], false);
	const far = still('far', geometryOf(farHouses().shape(() => 1)), materials[0], false);
	const object = new Group();
	object.name = 'eisbach-place';
	object.add(earth, solid, wood, cards.mesh, far);
	const middle = new Vector3(WAVE.at[0], ZERO + 4, WAVE.at[1]);
	let worn = first;
	const dress = (season: Season) => {
		foliage.uLeafy.value = stone.uLeafy.value = LEAFY[season];
		[ground.uLitter.value, ground.uBright.value, stone.uFallen.value] = FALLEN[season];
		far.visible = !inCity();
	};
	dress(first);
	const wear = (season: Season) => {
		worn = season;
		turns(season, (leaves) => {
			if (worn !== season) return;
			cards.wear(leaves);
			dress(season);
		});
	};
	return {
		layer: 'trees',
		object,
		update(frame: Frame) {
			if (worn !== frame.air.season) wear(frame.air.season);
			// High sun on full crowns: some of it comes through them, green and soft.
			const { air, sun } = frame;
			const high = Math.min(Math.max(sun.altitude / 25, 0), 1);
			stone.uThrough.value = 1.7 * foliage.uLeafy.value * (1 - air.cover) * high;
			cards.update(frame, middle);
			// From afar only the ground and the crowns are left.
			const away = frame.camera.position.distanceTo(middle);
			wood.visible = solid.visible = away < 150;
			const { thick } = wood.geometry.userData as { thick: number };
			wood.geometry.setDrawRange(0, away < 60 ? Number.POSITIVE_INFINITY : thick);
		},
		dispose() {
			cards.dispose();
			for (const mesh of [wood, solid, earth, far]) mesh.geometry.dispose();
			for (const material of materials) material.dispose();
			sheet.dispose();
			grit.dispose();
			foliage.uSheet.value = ground.uSheet.value = stone.uGrit.value = null;
		}
	};
}

export const build: EisbachBuild = ({ scene, renderer, height }) => {
	const sharp = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
	const sheet = made(drawing(sharp));
	const inCity = () => cityStands(scene);
	const { cards, canopy: _, ...shapes } = growGorge(inCity() ? height : null);
	return placed(
		{
			...{ sheet, grit: gritTexture(made(grits()), sharp) },
			...{ leaves: leavesOf(cards.list, 'summer'), shapes, inCity },
			turns: (season, wear) => wear(leavesOf(cards.list, season))
		},
		'summer'
	);
};
