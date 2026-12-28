// Every tree of the city as a card with its picture, for good: from above and from afar the city is
// green everywhere. Sixteen bytes a tree, unpacked by the card itself. Its shade of green is worked
// out there as well, so that a new season is one number and no list has to be sent again.
import {
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	PlaneGeometry,
	Sphere,
	Vector3
} from 'three';
import type { Season } from '../../../film/types';
import { farDepth, farMaterial, type Given } from '../../plants/far';
import type { Reach } from '../../plants/shade';
import { chance } from '../../plants/species';
import { hueWide, letGo, towardLamp } from '../../plants/stand';
import type { Grove } from './grove';

/** Metres one step of a place is, and how many tiles across and down share a square: sixty-five
 * thousand steps reach across it. */
const STEP = 0.02;
const [WIDE, DEEP] = [3, 2];
/** Steps of the small dice; a model's number and two of them share sixteen bits. */
const DICE = 64;

const given = (uHueWide: { value: number }): Given => ({
	key: '-packed',
	uniforms: { uHueWide },
	// iSpot: metres east, up and south of the square's corner, and the turn. iTree: height and width
	// in centimetres, luck, and the model with two more dice.
	head: /* glsl */ `
		attribute vec4 iSpot, iTree;
		uniform float uHueWide;`,
	open: /* glsl */ `
		vec4 iPlace = vec4(modelMatrix[3].xyz + iSpot.xyz * vec3(${STEP}, 0.01, ${STEP}),
			iSpot.w * ${((Math.PI * 2) / 65536).toFixed(10)});
		vec3 plantDice = vec3((iTree.z + 0.5) / 65536.0,
			(mod(floor(iTree.w / ${DICE}.0), ${DICE}.0) + 0.5) / ${DICE}.0,
			(mod(iTree.w, ${DICE}.0) + 0.5) / ${DICE}.0);
		vec4 iBox = vec4(iTree.x * 0.005, iTree.y * 0.005, floor(iTree.w / ${DICE * DICE}.0), plantDice.x);
		vec3 iHue = (0.93 + 0.14 * plantDice.z) * vec3(1.0 + (plantDice.x - 0.5) * uHueWide * 2.0,
			1.0 + (plantDice.y - 0.5) * uHueWide, 1.0 - plantDice.x * uHueWide);`,
	// The matrix of the square puts it back where it belongs.
	end: 'plantAt -= modelMatrix[3].xyz;'
});

export class Cards {
	readonly meshes: Mesh[] = [];
	private readonly uHueWide = { value: hueWide('summer') };
	private readonly squares: { mesh: Mesh; whose: number }[] = [];

	constructor(private readonly grove: Grove) {}

	/** Packs all trees, a square of the city at a step. The page keeps none of these lists. */
	*lay(own: Reach): Generator<Mesh, void> {
		const packed = given(this.uHueWide);
		const [material, depth] = [farMaterial(own, packed), farDepth(own, packed)];
		const plane = new PlaneGeometry(2, 2);
		for (const [whose, list] of this.sorted()) {
			const mesh = new Mesh(squareOf(this.grove, list, plane), material);
			mesh.name = 'cards';
			mesh.position.copy(mesh.geometry.userData.corner as Vector3);
			mesh.updateMatrix();
			mesh.matrixAutoUpdate = false;
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.customDepthMaterial = depth;
			mesh.onBeforeShadow = towardLamp;
			mesh.visible = this.grove.stands(whose);
			this.squares.push({ mesh, whose });
			this.meshes.push(mesh);
			yield mesh;
		}
	}

	/** The trees of each square; those that give way to a part of the city lie in squares of their own,
	 * so that they are gone in the very frame in which it stands. */
	private sorted(): [whose: number, list: number[]][] {
		const { tiles, whose } = this.grove;
		const [x0, z0] = [
			Math.min(...tiles.map(({ box }) => box.minX)),
			Math.min(...tiles.map(({ box }) => box.minZ))
		];
		const squares = new Map<string, [number, number[]]>();
		for (const { box, from, to } of tiles) {
			const across = Math.round((box.minX - x0) / (box.maxX - box.minX));
			const down = Math.round((box.minZ - z0) / (box.maxZ - box.minZ));
			for (let i = from; i < to; i++) {
				const key = `${Math.floor(across / WIDE)},${Math.floor(down / DEEP)},${whose[i]}`;
				const square = squares.get(key);
				if (square) square[1].push(i);
				else squares.set(key, [whose[i]!, [i]]);
			}
		}
		return [...squares.values()];
	}

	/** After somebody has come into the place of some trees, or left it. */
	again(): void {
		for (const { mesh, whose } of this.squares) mesh.visible = this.grove.stands(whose);
	}

	season(season: Season): void {
		this.uHueWide.value = hueWide(season);
	}

	dispose(): void {
		letGo(this.meshes);
	}
}

function squareOf(grove: Grove, list: readonly number[], plane: PlaneGeometry) {
	const trees = list.map((i) => grove.tree(i));
	const corner = new Vector3(Infinity, Infinity, Infinity);
	const spots = trees.map((t) => new Vector3(t.x, t.y + t.tall / 2, t.z));
	for (const t of trees) corner.min(new Vector3(t.x, t.y, t.z));
	corner.floor();
	const [spot, tree] = [new Uint16Array(list.length * 4), new Uint16Array(list.length * 4)];
	const dice = (luck: number, sides: number) => Math.floor(luck * sides);
	trees.forEach((t, k) => {
		const at = [(t.x - corner.x) / STEP, (t.y - corner.y) * 100, (t.z - corner.z) / STEP];
		if (Math.max(...at) > 65535) throw new Error('a square of trees is too wide');
		spot.set([...at.map(Math.round), dice(t.turn / (Math.PI * 2), 65536)], k * 4);
		const [a, b, c] = [chance(t.x, 1), chance(t.z, 2), chance(t.x, t.z)];
		const more = (t.model * DICE + dice(b, DICE)) * DICE + dice(c, DICE);
		const size = [Math.round(t.tall * 100), Math.round(t.wide * 100)];
		tree.set([...size, dice(a, 65536), more], k * 4);
	});
	const geometry = new InstancedBufferGeometry();
	geometry.setIndex(plane.index);
	for (const name of ['position', 'normal']) geometry.setAttribute(name, plane.getAttribute(name));
	geometry.setAttribute('iSpot', new InstancedBufferAttribute(spot, 4));
	geometry.setAttribute('iTree', new InstancedBufferAttribute(tree, 4));
	geometry.instanceCount = list.length;
	const ball = new Sphere().setFromPoints(spots);
	ball.radius += 20;
	ball.center.sub(corner);
	geometry.boundingSphere = ball;
	geometry.userData.corner = corner;
	return geometry;
}
