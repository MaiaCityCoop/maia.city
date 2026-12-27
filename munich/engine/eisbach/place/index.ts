// The gorge around the standing wave: bridge, walls, kerbs, deck, trodden banks, and the wood that
// closes over the water. All of it is grown when the place is built, in four draw calls, and it
// stands still but for the leaves.
import { type BufferGeometry, Group, type Material, Mesh, type Scene, Vector3 } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import type { EisbachBuild } from '..';
import type { Frame } from '../../part';
import { WAVE, ZERO } from '../plan';
import { barkMaterial } from './bark';
import { bridge } from './bridge';
import { Canopy } from './canopy';
import { Cards } from './cards';
import { mix, smooth, type V3 } from './dice';
import { farHouses } from './far';
import { foliage } from './foliage';
import { growGrit } from './grit';
import { ground, groundGeometry, groundMaterial } from './ground';
import { drawSheet } from './sheet';
import { Solid } from './solid';
import { stone, stoneMaterial } from './stone';
import { lowPlants } from './low';
import { thicket } from './thicket';
import { bigTrees } from './trees';
import { Tubes } from './tubes';
import { things } from './things';
import { walls } from './walls';

/** Fallen leaves on the ground, how bright they are, and on ledges, through the year. */
const FALLEN: Record<Season, [share: number, bright: number, ledges: number]> = {
	spring: [0.45, 0.05, 0],
	summer: [0.4, 0, 0.05],
	autumn: [0.92, 1, 1],
	winter: [0.66, 0.25, 0.4]
};

export type Gorge = {
	cards: Cards;
	wood: BufferGeometry;
	solid: BufferGeometry;
	earth: BufferGeometry;
	canopy: Canopy;
};

/** Everything that needs no graphics card, so that a test can count it. `land` is the city's, where
 * one stands around it. */
export function growGorge(land: HeightAt | null = null): Gorge {
	const alone = !land;
	const [tubes, cards, canopy, solid] = [new Tubes(), new Cards(), new Canopy(), new Solid()];
	const wood = { tubes, cards, canopy, stems: [] };
	bigTrees(wood, alone);
	thicket(wood, alone);
	lowPlants(wood);
	bridge(solid, land);
	walls(solid);
	things(solid);
	const light = (at: V3, normal: V3) => canopy.light(at, normal);
	for (const c of cards.list) {
		// Behind the queue the wall, the bridge and the oldest crowns stand close: there it is dark.
		const corner =
			c.at[0] > 917 && c.at[1] < ZERO + 8 ? mix(0.27, 1, smooth(-685, -694, c.at[2])) : 1;
		c.light = canopy.light(c.at) * (c.dim ?? corner);
	}
	return {
		...{ cards, canopy },
		wood: tubes.geometry(light),
		solid: solid.geometry(light),
		earth: groundGeometry(light, alone)
	};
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

export const build: EisbachBuild = ({ scene, renderer, height }) => {
	const sharp = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
	const sheet = drawSheet(sharp);
	foliage.uSheet.value = ground.uSheet.value = sheet;
	stone.uGrit.value = growGrit(sharp);
	const gorge = growGorge(cityStands(scene) ? height : null);
	const { cards } = gorge;
	const materials = [stoneMaterial(), barkMaterial(), groundMaterial()] as const;
	const leaves = cards.seal();
	const wood = still('wood', gorge.wood, materials[1], true);
	thin(wood);
	const solid = still('built', gorge.solid, materials[0], true);
	const earth = still('earth', gorge.earth, materials[2], false);
	const far = still(
		'far',
		farHouses().geometry(() => 1),
		materials[0],
		false
	);
	const object = new Group();
	object.name = 'eisbach-place';
	object.add(earth, solid, wood, leaves, far);
	const middle = new Vector3(WAVE.at[0], ZERO + 4, WAVE.at[1]);
	let worn: Season | null = null;
	const wear = (season: Season) => {
		worn = season;
		cards.season(season);
		stone.uLeafy.value = foliage.uLeafy.value;
		[ground.uLitter.value, ground.uBright.value, stone.uFallen.value] = FALLEN[season];
		far.visible = !cityStands(scene);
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
			stone.uGrit.value?.dispose();
		}
	};
};
