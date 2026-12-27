// The level ground in one piece: pitch, path and forecourt out to the pavement of the street, with a
// skirt round its rim so that no gap shows where the city's own ground begins.
import {
	BufferAttribute,
	BufferGeometry,
	Mesh,
	MeshStandardMaterial,
	ShapeUtils,
	Vector2,
	Vector3
} from 'three';
import type { Season } from '../../../film/types';
import { underSky } from '../../meadow/light';
import { YEAR } from '../../meadow/seasons';
import { weathered } from '../../surface';
import type { Look } from '../hooks';
import { OUTLINE } from './outline';
import { placed } from './skin';
import { TURF_COLOUR, TURF_HEAD } from './turf.glsl';

/** It lies this much over the level the city's land is bent to. */
export const OVER = 0.02;

function sheet(): BufferGeometry {
	const ring = OUTLINE.map(([x, z]) => new Vector2(x, z));
	const at: number[] = [];
	const normal: number[] = [];
	const index: number[] = [];
	for (const { x, y } of ring) {
		at.push(x, OVER, y);
		normal.push(0, 1, 0);
	}
	const up = (a: number, b: number, c: number) => {
		const [p, q, r] = [ring[a]!, ring[b]!, ring[c]!];
		const turn = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
		index.push(...(turn < 0 ? [a, b, c] : [a, c, b]));
	};
	for (const [a, b, c] of ShapeUtils.triangulateShape(ring, [])) up(a!, b!, c!);
	ring.forEach((p, i) => {
		const q = ring[(i + 1) % ring.length]!;
		const first = at.length / 3;
		at.push(p.x, OVER, p.y, q.x, OVER, q.y, q.x, -1.4, q.y, p.x, -1.4, p.y);
		const long = Math.hypot(q.x - p.x, q.y - p.y);
		for (let k = 0; k < 4; k++) normal.push((q.y - p.y) / long, 0, -(q.x - p.x) / long);
		index.push(first, first + 1, first + 2, first, first + 2, first + 3);
		index.push(first, first + 2, first + 1, first, first + 3, first + 2);
	});
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
	g.setIndex(index);
	g.computeBoundingSphere();
	return g;
}

/** How much of the worn places is bare earth: hardly any while the grass grows. */
const MUD: Record<Season, number> = { spring: 0.4, summer: 0.1, autumn: 0.3, winter: 0.9 };

/** What feed, water and a mower twice a week make of a park's colours. */
export const FED = [1.4, 1.5, 1.25] as const;
function greens(season: Season): [Vector3, Vector3] {
	const { leaf, through, straw } = YEAR[season];
	const layer = leaf.map((l, i) => underSky(l, through[i]!)) as [number, number, number];
	return [
		new Vector3(layer[0] * FED[0], layer[1] * FED[1], layer[2] * FED[2]),
		new Vector3(...straw).multiplyScalar(1.1)
	];
}

export class Ground {
	readonly mesh: Mesh;
	private season?: Season;
	private readonly grass = { value: new Vector3() };
	private readonly straw = { value: new Vector3() };
	private readonly frost = { value: 0 };
	private readonly mud = { value: 0 };

	constructor() {
		const m = weathered(new MeshStandardMaterial({ roughness: 0.9 }), {
			...{ soak: 0.34, film: 0.5, snow: true },
			...{ head: TURF_HEAD, colour: TURF_COLOUR },
			rough: 'roughnessFactor = rough_;'
		});
		placed(m, 'ground', true, false);
		const before = m.onBeforeCompile;
		m.onBeforeCompile = (shader, gl) => {
			before.call(m, shader, gl);
			const own = { uGrass: this.grass, uStraw: this.straw, uFrost: this.frost, uMud: this.mud };
			Object.assign(shader.uniforms, own);
		};
		this.mesh = new Mesh(sheet(), m);
		this.mesh.name = 'pitch and forecourt';
		this.mesh.receiveShadow = true;
	}

	update({ frame }: Look): void {
		const { season } = frame.air;
		if (season === this.season) return;
		this.season = season;
		const [leaf, straw] = greens(season);
		this.grass.value.copy(leaf);
		this.straw.value.copy(straw);
		this.frost.value = season === 'winter' ? 1 : 0;
		this.mud.value = MUD[season];
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshStandardMaterial).dispose();
	}
}
