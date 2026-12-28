// Faces for the plain bodies: windows, plaster, shops, cornices, tiles and dormers.
import { Group, MathUtils, type Mesh, type MeshStandardMaterial } from 'three';
import { BLOOM } from '../air';
import type { Build, Kit } from '../parts';
import { Blocks, solid } from './blocks';
import { crown } from './dormers';
import type { Baked, House } from './houses';
import { facesMaterial } from './material';
import { Near } from './near';
import { Rooftop } from './rooftop';
import { Soup } from './soup';
import { grain, signs } from './textures';
import { trim } from './trim';

/** Squares of modelled detail, and how far from the camera each kind is still worth drawing. */
const CELL = 240;
const REACH = { trim: 420, crown: 1900 } as const;
/** Down in the street the next houses hide the roofs behind them, so there the crowns end here. */
const LOW = 620;
/** Farther out the shadow of a gutter or a chimney is thinner than a pixel of the shadow map. */
const SHADE = { trim: 260, crown: 650 } as const;
/** Metres from where a small city was opened up to which its houses have modelled detail at all. */
const SMALL = { pocket: { trim: 500, crown: 800 }, bare: { trim: 250, crown: 500 } } as const;
type Kind = keyof typeof REACH;
type Detail = { mesh: Mesh; x: number; z: number; reach: number; shade: number };

function detail(
	houses: House[],
	c: Baked,
	material: MeshStandardMaterial,
	small: Kit['small']
): Detail[] {
	const piles = new Map<string, { soup: Soup; x: number; z: number; kind: Kind }>();
	const pile = (kind: Kind, h: House) => {
		const { ax, az } = h.rings[0]![0]!;
		const size = kind === 'trim' ? CELL : CELL * 2;
		const [i, j] = [Math.floor(ax / size), Math.floor(az / size)];
		const key = `${kind}${i}:${j}`;
		let p = piles.get(key);
		if (!p)
			piles.set(key, (p = { soup: new Soup(), x: (i + 0.5) * size, z: (j + 0.5) * size, kind }));
		return p.soup;
	};
	for (const h of houses) {
		if (!h.core) continue;
		const { ax, az } = h.rings[0]![0]!;
		const far = small ? Math.hypot(ax - small.x, az - small.z) : 0;
		const most = small ? SMALL[small.rung] : { trim: Infinity, crown: Infinity };
		if (far > most.crown) continue;
		const roof = new Rooftop(h, c);
		if (far < most.trim) trim(pile('trim', h), h, roof);
		crown(pile('crown', h), h, roof, true);
	}
	return [...piles.values()]
		.filter(({ soup }) => soup.corners)
		.map(({ soup, x, z, kind }) => ({
			mesh: solid(soup.geometry(), material),
			x,
			z,
			reach: REACH[kind],
			shade: SHADE[kind]
		}));
}

export const buildFacades: Build = ({ baked, scene, height, small }) => {
	const object = new Group();
	object.name = 'faces';
	// Houses that come tile by tile bring their faces along (stream/houses).
	const streamed = scene.getObjectByName('blocks')?.userData.faced;
	if (streamed) return { layer: 'facades', object, update: () => {}, dispose: () => {} };
	const uniforms = {
		uGrain: { value: grain() },
		uSigns: { value: signs() },
		uHour: { value: 12 },
		uBloom: { value: 1 }
	};
	const material = facesMaterial(uniforms);
	// The plain bodies are already there; the faces draw the same geometry in their place.
	const found = scene.getObjectByName('blocks');
	const blocks =
		found instanceof Blocks ? found : new Blocks(baked.buildings.arrays, () => false, height);
	blocks.faces = object;
	blocks.skin = material;
	for (const geometry of blocks.geometries) object.add(solid(geometry, material));
	const c = baked.buildings.arrays as unknown as Baked;
	const details = detail(blocks.houses, c, material, small);
	for (const { mesh } of details) object.add(mesh);
	const near = new Near(blocks.houses, material);
	object.add(near.mesh);
	return {
		layer: 'facades',
		object,
		update({ air, camera, above }) {
			uniforms.uHour.value = air.hour;
			uniforms.uBloom.value = BLOOM[air.season];
			const { x, y, z } = camera.position;
			near.update(x, z, above);
			const sight = LOW + (REACH.crown - LOW) * MathUtils.smoothstep(above, 25, 90);
			for (const { mesh, x: mx, z: mz, reach, shade } of details) {
				const far = Math.hypot(mx - x, mz - z, y * 0.6);
				mesh.visible = far < Math.min(reach, sight);
				mesh.castShadow = far < shade;
			}
		},
		dispose() {
			material.dispose();
			for (const child of object.children) (child as Mesh).geometry.dispose();
			for (const { value } of [uniforms.uGrain, uniforms.uSigns]) value.dispose();
		}
	};
};
