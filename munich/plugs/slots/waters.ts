// Running and standing water: 32 metres of a river, a stream or a lake shore, dug by numbers and
// filled by the city's own water.
import {
	Group,
	Mesh,
	MeshStandardMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	type Texture
} from 'three';
import type { Frame } from '../../engine/part';
import { weathered } from '../../engine/surface';
import { chance } from '../../engine/plants/species';
import { CELLS, LAYERS, type LayerName, NAMES, squeeze, TILE } from '../../engine/water/file';
import { ATLAS_GLSL, FIND_GLSL } from '../../engine/water/glsl/atlas';
import { feed, uniformsOf, waterMaterial } from '../../engine/water/material';
import { Patches } from '../../engine/water/patches';
import { Sheet } from '../../engine/water/sheet';
import { calm, tideAt } from '../../engine/water/tide';
import { Wakes } from '../../engine/water/wakes';
import { buildWalls } from '../../engine/water/walls';
import { WAVE } from '../../engine/water/wave';
import type { Family, Shown } from '../families';
import { alone, ask, free, room } from './alone';
import { cut } from './block';

export type Reach = {
	/** Metres from shore to shore, from the ground down to the water, and from there to the bed. */
	wide: number;
	below: number;
	deep: number;
	/** Metres a second. */
	speed: number;
	/** Metres the bank runs inland for each metre it rises; 0 is a wall. */
	bank: number;
	/** 0 earth, 0.5 gravel, 1 dressed stone; 0 smooth, 1 white water. */
	stony: number;
	rough: number;
	/** Its share of the Isar's rise and fall. Under 0.02 it is a lake and has the wind's waves. */
	swing: number;
	/** How far it winds, in metres to either side. */
	winds: number;
};

const HALF = TILE / 2;

/** Where the middle of the water lies at a place along it. */
const winding = (row: Reach, seed: number) => {
	const turn = chance(seed, 1) * Math.PI * 2;
	return (z: number) => row.winds * Math.sin((z / TILE) * Math.PI * 1.4 + turn);
};
const levelAt = (row: Reach, z: number) => -row.below - (z + HALF) * row.rough * 0.006;

/** The cut through it stops at the water, and at its banks where they slope. */
function block(row: Reach, seed: number, foot: number): Mesh {
	const bend = winding(row, seed);
	return cut(HALF, foot, (x, z) => {
		const inside = row.wide / 2 - Math.abs(x - bend(z));
		if (inside <= 0) return 0;
		return Math.max(levelAt(row, z), row.bank > 0.08 ? -inside / row.bank : -Infinity);
	});
}

/** One tile of water as the bake would write it, running south through the origin. */
function dug(row: Reach, seed: number, [x0, z0]: readonly [number, number]) {
	const layers = Object.fromEntries(NAMES.map((name) => [name, new Float32Array(CELLS)])) as Record<
		LayerName,
		Float32Array
	>;
	const bend = winding(row, seed);
	for (let i = 0; i < CELLS; i++) {
		const [x, z] = [(i % TILE) + 0.5 - HALF, Math.floor(i / TILE) + 0.5 - HALF];
		const off = Math.abs(x - bend(z)) / (row.wide / 2);
		const edge = Math.min(Math.max(row.wide / 2 - Math.abs(x - bend(z)), -12), 11.9);
		// Deepest in the middle, and never quite even.
		const hollow = Math.max(1 - off ** 3, 0.12) * (0.85 + 0.3 * chance(seed * 97 + i, 2));
		layers.level[i] = levelAt(row, z);
		layers.bed[i] = -row.deep * (row.bank < 0.08 ? 1 : hollow);
		layers.flowX[i] = (row.speed * (bend(z + 1) - bend(z - 1))) / 2;
		layers.flowZ[i] = row.speed * Math.max(1 - off ** 4 * 0.7, 0.2);
		layers.edge[i] = edge;
		layers.bank[i] = row.bank;
		layers.stony[i] = row.stony;
		layers.rough[i] = row.rough;
		layers.swing[i] = row.swing;
	}
	const steps = NAMES.map((name) => [name, squeeze(layers[name], LAYERS[name])]);
	const shore = (side: number) => (v: number) => [bend(v) + (side * row.wide) / 2 + x0, v + z0];
	// The outline closes outside the tile, or a wall would stand across the water at either end.
	const inner = Array.from({ length: TILE + 1 }, (_, i) => (i - HALF) * 0.9995);
	const down = [-HALF - 1.5, ...inner, HALF + 1.5];
	const ring = [...down.map(shore(1)), ...down.reverse().map(shore(-1))];
	return {
		...Object.fromEntries(steps),
		tiles: new Uint16Array(1),
		ringSizes: Uint16Array.of(ring.length),
		ringPoints: Int32Array.from(ring.flat().map((v) => Math.round(v * 100)))
	};
}

/** Turf with a hole where the water is. */
function turf(uniforms: ReturnType<typeof uniformsOf>, [x, z]: readonly [number, number]): Mesh {
	const material = weathered(new MeshStandardMaterial({ color: 0x5b6b3a, roughness: 1 }), {
		head: `${ATLAS_GLSL}\n${FIND_GLSL}`,
		colour: `if (waterEdge(vCity.xz + vec2(${x.toFixed(2)}, ${z.toFixed(2)})) > 0.0) discard;
			diffuseColor.rgb *= 0.65 + 0.4 * cityNoise(vCity.xz * 3.1) + 0.3 * cityNoise(vCity.xz * 23.0);`
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
	};
	material.customProgramCacheKey = () => `turf ${x} ${z}`;
	const mesh = new Mesh(new PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2), material);
	mesh.receiveShadow = true;
	return mesh;
}

function flowing(row: Reach, seed: number, wave: boolean): Shown {
	// The standing wave knows its place in the city, so its tile is dug there and carried here.
	const at = wave ? WAVE.at : ([0, 0] as const);
	const meta = { tiles: 1, minX: at[0] - HALF, minZ: at[1] - HALF, wide: 1, high: 1 };
	const sheet = new Sheet(meta, dug(row, seed, at), () => 0);
	const uniforms = uniformsOf(sheet);
	const material = waterMaterial(uniforms);
	const patches = new Patches(sheet, sheet.bases, material);
	// It stands on the floor as a block with some earth under the water, or nobody would see it.
	// Walls go down to their own foot under the bed.
	const lift = row.below + (row.bank < 0.08 ? row.deep + 0.9 : 0.4 + row.rough * 0.2);
	room(patches.object, [HALF], 0.3, at);
	const walls = buildWalls(sheet);
	const there = new Group();
	there.position.set(-at[0], lift, -at[1]);
	there.add(patches.object, walls);
	const [tide, own, eye] = [calm(), new Wakes(), new PerspectiveCamera()];
	const ground = turf(uniforms, at);
	const sides = block(row, seed, -lift);
	ground.position.y = sides.position.y = lift;
	return alone(
		[there, ground, sides],
		{
			update({ air, time, camera }: Frame) {
				tideAt(tide, air, time);
				own.update(time, 0, 0);
				feed(uniforms, tide, own, air);
				eye.copy(camera, false);
				eye.position.add({ x: at[0], y: -lift, z: at[1] });
				patches.update(eye);
			},
			dispose() {
				patches.dispose();
				free([walls, ground, sides]);
				material.dispose();
				for (const { value } of Object.values(uniforms))
					if ((value as Partial<Texture>).isTexture) (value as Texture).dispose();
			}
		},
		{ row, seen: [...sheet.fields.bed.slice(0, 64)] }
	);
}

export const waters: Family<Reach> = {
	name: 'water.reach',
	version: 1,
	about: {
		family: 'water',
		grown: 'all',
		from: 'level, bed, flow, bank, stone and roughness for every square metre, waves by the wind, colour, ice and leaves by season and rain (engine/water/); pebbles and ripples drawn by code',
		lacks:
			'the shape of the Eisbach’s wave stands in WAVE, which is written into the shader as fixed numbers; here the water mirrors the sky only, for the mirror of trees and bridges is a full-screen step of the city'
	},
	says: 'In: metres and shares, as the bake writes them for every cell. Out: 32 m of water with bed and banks, cut out of the ground as a block. In the city the map gives course and width, and these are its usual sizes.',
	own: {
		isar: {
			...{ wide: 22, below: 1.3, deep: 0.9, speed: 1.6, bank: 3 },
			...{ stony: 0.5, rough: 0.35, swing: 1, winds: 1.5 }
		},
		stream: {
			...{ wide: 7, below: 0.7, deep: 0.8, speed: 1.1, bank: 1.2 },
			...{ stony: 0.1, rough: 0.12, swing: 0.2, winds: 3 }
		},
		canal: {
			...{ wide: 9, below: 1.2, deep: 1.3, speed: 1.8, bank: 0 },
			...{ stony: 1, rough: 0.2, swing: 0.2, winds: 0 }
		},
		lake: {
			...{ wide: 24, below: 0.45, deep: 1.6, speed: 0, bank: 1.6 },
			...{ stony: 0.2, rough: 0, swing: 0, winds: 2.5 }
		},
		wave: {
			...{ wide: WAVE.half * 2, below: 1.6, deep: 1.1, speed: WAVE.speed, bank: 0 },
			...{ stony: 1, rough: 0.6, swing: 0.2, winds: 0 }
		}
	},
	limits: {
		...{ wide: [2, 28], below: [0.1, 4], deep: [0.1, 4], speed: [0, 5.5], bank: [0, 6] },
		...{ stony: [0, 1], rough: [0, 1], swing: [0, 1], winds: [0, 6] }
	},
	most: { calls: 8, triangles: 45_000, mb: 4 },
	cost: (row, key) => ask(waters.show!(row, 1, key)),
	show: (row, seed, key) => flowing(row, seed, key === 'wave')
};
