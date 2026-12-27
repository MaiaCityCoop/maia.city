// The Seestadl, the barn next door: a long house of dark boards on a stone foot under a tiled
// roof. Its outline and height are the map's; boards, doors and windows are chosen.
import { DoubleSide, Group, Mesh, type MeshStandardMaterial } from 'three';
import { material } from '../../materials';
import { groundAt } from '../place';
import { Mould, type V3 } from './mould';
import { sideOf, WAYS } from './side';
import { panes } from './skins';

const BOX = { x0: 1702.4, z0: -2396.2, x1: 1738.6, z1: -2381.6 };
const [EAVES, RIDGE, OUT] = [3.3, 6.44, 1.1];
const BASE = groundAt((BOX.x0 + BOX.x1) / 2, BOX.z1) + 0.1;

/** Boards with a batten over every joint, on a stone foot, and the doors. */
function walls(wood: Mould, stone: Mould, pane: Mould): void {
	for (const way of WAYS) {
		const s = sideOf(BOX, way);
		const gable = way === 'west' || way === 'east';
		// A bar standing on the wall: `wide` along it, `deep` out of it.
		const bar = (u: number, out: number, y: number, wide: number, high: number, deep: number) =>
			wood.box(s.at(u, out, y), gable ? [deep, high, wide] : [wide, high, deep]);
		const [low, high] = [BASE + 0.7, BASE + EAVES - 0.05];
		const foot = [BASE - 1.2, low] as const;
		stone.quad(
			...([s.at(-0.05, 0.05, foot[0]), s.at(s.long + 0.05, 0.05, foot[0])] as const),
			...([s.at(s.long + 0.05, 0.05, foot[1]), s.at(-0.05, 0.05, foot[1])] as const)
		);
		wood.quad(s.at(0, 0, low), s.at(s.long, 0, low), s.at(s.long, 0, high), s.at(0, 0, high));
		for (let u = 0.12; u < s.long; u += 0.24)
			bar(u, 0.012, (low + high) / 2, 0.045, high - low, 0.03);
		if (gable)
			wood.tri(s.at(0, 0, high), s.at(s.long, 0, high), s.at(s.long / 2, 0, BASE + RIDGE - 0.1));
		for (const share of way === 'south' ? [0.2, 0.5, 0.8] : [0.5]) {
			const u = s.long * share;
			const q = (a: number, y: number): V3 => s.at(u + a, 0.07, BASE + y);
			pane.quad(q(-1.4, 0.05), q(1.4, 0.05), q(1.4, 2.6), q(-1.4, 2.6));
			wood.tint = [0.62, 0.62, 0.62];
			for (const a of [-1.45, 0, 1.45]) bar(u + a, 0.09, BASE + 1.35, 0.14, 2.7, 0.1);
			for (const y of [0.9, 1.75, 2.66]) bar(u, 0.09, BASE + y, 2.9, 0.06, 0.08);
			wood.tint = [1, 1, 1];
		}
	}
}

/** Two slopes that reach over the walls, dark below, and round tiles along the ridge. */
function roof(tiles: Mould): void {
	const middle = (BOX.z0 + BOX.z1) / 2;
	const [a, b] = [BOX.x0 - OUT, BOX.x1 + OUT];
	const top = BASE + RIDGE;
	for (const z of [BOX.z1 + OUT, BOX.z0 - OUT]) {
		const low = top - ((RIDGE - EAVES) / ((BOX.z1 - BOX.z0) / 2)) * Math.abs(middle - z);
		const [from, to] = z > middle ? [a, b] : [b, a];
		for (const [k, up] of [
			[0, 1],
			[-0.18, 0.4]
		] as const) {
			tiles.tint = [up, up, up];
			tiles.quad(
				[from, low + k, z],
				[to, low + k, z],
				[to, top + k, middle],
				[from, top + k, middle]
			);
		}
	}
	tiles.tint = [0.9, 0.9, 0.9];
	tiles.tube([[a, top, middle] as V3, [b, top, middle]], 0.13, 7);
}

export class Barn {
	readonly object = new Group();
	private readonly skins: MeshStandardMaterial[];

	constructor() {
		const [wood, stone, tiles, pane] = [new Mould(), new Mould(), new Mould(), new Mould()];
		walls(wood, stone, pane);
		roof(tiles);
		this.skins = [
			material('floorboards', { map: 'uv', colour: 0x5b4430, rough: 0.85 }),
			material('sandstone', { map: 'uv', colour: 0x99917f }),
			material('tiles', { map: 'uv', colour: 0x9c5038 }),
			panes()
		];
		[wood, stone, tiles, pane].forEach((clay, i) => {
			const skin = this.skins[i]!;
			skin.vertexColors = true;
			if (i === 2) skin.side = DoubleSide;
			const mesh = new Mesh(clay.geometry(), skin);
			mesh.castShadow = i !== 3;
			mesh.receiveShadow = true;
			mesh.matrixAutoUpdate = false;
			this.object.add(mesh);
		});
	}

	update(): void {}

	dispose(): void {
		for (const child of this.object.children) (child as Mesh).geometry.dispose();
		for (const skin of this.skins) skin.dispose();
	}
}
