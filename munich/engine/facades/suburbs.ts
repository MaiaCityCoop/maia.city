// The city goes on beyond the baked map: rows of houses to the haze, and the few tall buildings
// everybody knows from the skyline, at their real places and heights. Whoever stands on a tower sees
// roofs up to the horizon and not the end of a table. Seen only from far off, so a row of houses is
// one body with a ridge.
import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { WORLD } from '../../city/geo';
import { weathered } from '../surface';
import { EDGE, GREEN, groundAt, SUNK } from './beyond';
import { pick } from './houses';

/** Quarters of one street grid, and the block between two streets in them. */
const QUARTER = 640;
const BLOCK = [128, 66] as const;
/** Metres from Marienplatz, half its sides and its height: published numbers. */
const TALL: readonly (readonly [number, number, number, number, number])[] = [
	// The Olympic tower's shaft and its basket, the four cylinders beside it.
	[-1624, -4125, 5, 5, 291],
	[-1624, -4125, 12, 12, 190],
	[-1229, -4380, 20, 20, 101],
	// The bank's towers in the east, the two towers in the north, the one at the ring road.
	[3076, -1446, 17, 17, 114],
	[1348, -4615, 7, 18, 126],
	[1385, -4580, 7, 18, 113],
	[-3300, -4982, 13, 25, 146]
];

/** The middle tones of the baked roofs: from kilometres away no roof is one clear red. */
const ROOF = [
	[118, 94, 82],
	[106, 86, 76],
	[126, 97, 82],
	[92, 78, 71],
	[118, 114, 107],
	[138, 132, 122],
	[96, 92, 87],
	[82, 76, 71]
] as const;
/** Trees along a street or in a yard, seen as one dark belt. */
const LEAVES = [
	[58, 68, 44],
	[66, 74, 46],
	[52, 62, 42]
] as const;

/** A house of length, depth and height 1 with its ridge along x; no floor. */
function row(): BufferGeometry {
	const e = 0.68;
	const quad = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, a, c, d].flat();
	const [w, n, s, x] = [-0.5, -0.5, 0.5, 0.5];
	const at = [
		...quad([w, 0, s], [x, 0, s], [x, e, s], [w, e, s]),
		...quad([x, 0, n], [w, 0, n], [w, e, n], [x, e, n]),
		...quad([x, 0, s], [x, 0, n], [x, e, n], [x, e, s]),
		...quad([w, 0, n], [w, 0, s], [w, e, s], [w, e, n]),
		...quad([w, e, s], [x, e, s], [x, 1, 0], [w, 1, 0]),
		...quad([x, e, n], [w, e, n], [w, 1, 0], [x, 1, 0]),
		...[x, e, s, x, e, n, x, 1, 0],
		...[w, e, n, w, e, s, w, 1, 0]
	];
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.computeVertexNormals();
	return g;
}

type Body = {
	x: number;
	z: number;
	turn: number;
	size: readonly [number, number, number];
	n: number;
	/** A belt of trees instead of a row of houses. */
	leafy?: boolean;
};

const green = (x: number, z: number) =>
	GREEN.some(([ax, az, bx, bz, wide]) => {
		const [dx, dz] = [bx - ax, bz - az];
		const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0), 1);
		return Math.hypot(ax + dx * t - x, az + dz * t - z) < wide;
	});
const onMap = (x: number, z: number) =>
	x > WORLD.minX - 30 && x < WORLD.maxX + 30 && z > WORLD.minZ - 30 && z < WORLD.maxZ + 30;

/** Rows of houses, quarter by quarter, thinner towards the edge. */
export function suburbs(): Body[] {
	const out: Body[] = [];
	const count = Math.ceil(EDGE / QUARTER);
	for (let i = -count; i < count; i++)
		for (let j = -count; j < count; j++) {
			const quarter = pick(0.31, i * 71 + j * 13);
			const turn = quarter * Math.PI;
			const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
			const [cx, cz] = [(i + 0.5) * QUARTER, (j + 0.5) * QUARTER];
			for (let u = -QUARTER; u < QUARTER; u += BLOCK[0])
				for (let v = -QUARTER; v < QUARTER; v += BLOCK[1] / 2) {
					const n = i * 7919 + j * 104729 + u * 3 + v;
					const x = cx + u * cos - v * sin;
					const z = cz + u * sin + v * cos;
					if (Math.abs(x - cx) > QUARTER / 2 || Math.abs(z - cz) > QUARTER / 2) continue;
					const far = Math.hypot(x, z);
					if (onMap(x, z) || far > EDGE || green(x, z)) continue;
					if (pick(0.5, n) > 1.02 - 0.62 * (far / EDGE) ** 2) continue;
					const low = 1 - 0.45 * (far / EDGE);
					// The farther out, the more green stands between the houses.
					const leafy = pick(0.8, n) < 0.2 + 0.22 * (far / EDGE);
					const size = [
						BLOCK[0] * (0.42 + 0.5 * pick(0.7, n)),
						(leafy ? 13 : 11) + 3 * pick(0.2, n),
						(leafy ? 10 + 7 * pick(0.9, n) : (12 + 14 * pick(0.9, n)) * low) + SUNK
					] as const;
					// Every fourth row closes its block instead of running along the street.
					out.push({ x, z, turn: pick(0.4, n) < 0.25 ? turn + Math.PI / 2 : turn, size, n, leafy });
				}
		}
	return out;
}

/** What the painter knows about a wall or roof kilometres away: its tone, and rows of windows. */
const COLOUR = /* glsl */ `
	diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2)) * (0.75 + 0.5 * cityNoise(vCity.xz * 0.09));
	bool leaves = diffuseColor.g > diffuseColor.r;
	if (leaves) diffuseColor.rgb *= 0.55 + 0.9 * cityNoise(vCity.xz * 0.14 + vCity.y * 0.2);
	else if (vUpward.y > 0.2) diffuseColor.rgb *= vec3(1.12, 1.0, 0.76);
	else {
		float tone = cityHash(floor(vCity.xz / 19.0));
		diffuseColor.rgb = mix(vec3(0.62, 0.55, 0.44), vec3(0.5, 0.49, 0.47), tone) * (0.62 + 0.2 * cityNoise(vCity.xy * 0.3));
	}`;

type Copies = { shape: BufferGeometry; material: MeshStandardMaterial };
function copies({ shape, material }: Copies, list: readonly Body[]): InstancedMesh {
	const [matrix, colour, up] = [new Matrix4(), new Color(), new Vector3(0, 1, 0)];
	const [place, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
	const mesh = new InstancedMesh(shape, material, list.length);
	list.forEach((b, k) => {
		place.set(b.x, groundAt(b.z), b.z);
		turn.setFromAxisAngle(up, -b.turn);
		size.set(b.size[0], b.size[2], b.size[1]);
		mesh.setMatrixAt(k, matrix.compose(place, turn, size));
		const tones = b.leafy ? LEAVES : ROOF;
		const rgb = tones[Math.floor(pick(0.6, b.n) * tones.length)]!;
		mesh.setColorAt(k, colour.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255));
	});
	mesh.computeBoundingSphere();
	mesh.matrixAutoUpdate = false;
	return mesh;
}

export function buildSuburbs(): Group {
	const group = new Group();
	group.name = 'suburbs';
	const material = weathered(new MeshStandardMaterial({ roughness: 0.9 }), { colour: COLOUR });
	const sectors = new Map<number, Body[]>();
	for (const b of suburbs()) {
		const key = Math.floor(((Math.atan2(b.z, b.x) / Math.PI + 1) / 2) * 12) % 12;
		const list = sectors.get(key);
		if (list) list.push(b);
		else sectors.set(key, [b]);
	}
	const shape = row();
	for (const list of sectors.values()) group.add(copies({ shape, material }, list));
	const tall = TALL.map(
		([x, z, a, b, high], n): Body => ({ x, z, turn: 0.3, n, size: [a * 2, b * 2, high + SUNK] })
	);
	group.add(copies({ shape: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material }, tall));
	return group;
}
