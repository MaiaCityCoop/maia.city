// What the evening's guests have brought: bicycles leaned against the railing, and bottles on the
// iron and on the ground beside their feet, none with a label.
import {
	Color,
	InstancedMesh,
	LatheGeometry,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector2,
	Vector3
} from 'three';
import type { Frame } from '../../part';
import { light } from '../../traffic/drive';
import { type Fleet, LAMP } from '../../traffic/fleet';
import { chance } from '../../traffic/sim/kinds';
import type { Pose } from '../../traffic/sim/pose';
import { SEAT } from '../bridge/shape';
import { ARCH, at, EDGE, level, SPAN, SPANS } from '../plan';
import { isOpen } from '../platform/plan';
import { sittingNow } from './crowd';

type Leaned = Pose & { lean: number; rank: number; id: number };
const FRAMES = [0x15171a, 0x1d2b3f, 0x6d1218, 0x8d9296, 0x24402e, 0xb6a27a, 0x0f3a4a];
/** How many bicycles lean at both railings on the best evening. */
export const LEANED = 34;

export class Bicycles {
	private readonly list: Leaned[] = [];

	constructor(private readonly fleet: Fleet) {
		for (let n = 0; n < LEANED; n++) {
			const side = n % 3 === 2 ? 1 : -1;
			const seed = 5100 + n;
			// They stand in twos and threes, where the arches come down.
			const pier = Math.floor(chance(seed, 1) * (SPANS + 1));
			const s = Math.min(Math.max(pier * SPAN + (chance(seed, 2) - 0.5) * 15, 3), SPAN * SPANS - 3);
			if ([-1.2, 0, 1.2].some((d) => isOpen(s + d, side))) continue;
			if (this.list.some((b) => Math.hypot(...near(b, at(s, side * EDGE))) < 0.75)) continue;
			const [x, z] = at(s, side * (EDGE - 0.36));
			const [a, b] = [at(s, 0), at(s + 1, 0)];
			const way = chance(seed, 3) < 0.5 ? 1 : -1;
			const id = fleet.add('bike left');
			const bike = {
				...{ x, z, y: level(s) + 0.01, fx: (b[0] - a[0]) * way, fz: (b[1] - a[1]) * way },
				...{ fy: ((level(s + 1) - level(s - 1)) / 2) * way, steer: (chance(seed, 4) - 0.5) * 0.9 },
				// Its left is west when it looks north, and there the western railing is.
				...{ lean: -side * way * 0.17, rank: chance(seed, 5), id }
			};
			fleet.dress(id, light(FRAMES[n % FRAMES.length]!), 0, 0);
			fleet.place(id, bike, bike.lean);
			fleet.drive(id, LAMP.parked, chance(seed, 6) * 6, bike.steer);
			this.list.push(bike);
		}
	}

	update(frame: Frame): void {
		const share = 0.12 + 0.88 * sittingNow(frame.air);
		for (const b of this.list)
			if (b.rank > share || !this.fleet.close(b, 160)) this.fleet.hide(b.id);
			else this.fleet.show(b.id, b.x, b.y, b.z);
	}
}
const near = (b: Pose, [x, z]: readonly [number, number]): [number, number] => [b.x - x, b.z - z];

/** Half a litre, 27 cm high, as wide as a hand can hold. */
const BOTTLE = [
	[0.001, 0.002],
	[0.032, 0.002],
	[0.034, 0.01],
	[0.034, 0.165],
	[0.029, 0.19],
	[0.016, 0.225],
	[0.0135, 0.258],
	[0.0155, 0.262],
	[0.0155, 0.272],
	[0.009, 0.272]
] as const;
const GLASS = [0x3a1c08, 0x3a1c08, 0x43220b, 0x12301a];

export class Bottles {
	readonly object: InstancedMesh;
	private readonly most: number;

	constructor() {
		const spots: [number, number, number][] = [];
		for (let i = 0; i <= SPANS; i++)
			for (const side of [-1, 1])
				for (let k = 0; k < 7; k++) {
					const seed = 6400 + i * 31 + (side > 0 ? 15 : 0) + k;
					if (chance(seed, 1) < (side > 0 ? 0.6 : 0.3)) continue;
					// On the plate between two of them, or on the pavement before their feet.
					const high = chance(seed, 3) < 0.35;
					const s = i * SPAN + (high ? ((k % 3) - 1) * 0.62 : (chance(seed, 2) - 0.5) * 3);
					if (s < 0.5 || s > SPAN * SPANS - 0.5) continue;
					const t = high ? ARCH + 0.02 : ARCH + 0.55 + 0.35 * chance(seed, 4);
					const [x, z] = at(s, side * t);
					spots.push([x, level(s) + (high ? SEAT : 0), z]);
				}
		// Filled from all arches alike as the evening goes on.
		spots.sort((a, b) => chance(Math.round(a[2] * 100), 5) - chance(Math.round(b[2] * 100), 5));
		this.most = spots.length;
		this.object = new InstancedMesh(
			new LatheGeometry(
				BOTTLE.map(([r, y]) => new Vector2(r, y)),
				9
			),
			new MeshStandardMaterial({ roughness: 0.08 }),
			this.most
		);
		const [m, q, up, one] = [
			new Matrix4(),
			new Quaternion(),
			new Vector3(0, 1, 0),
			new Vector3(1, 1, 1)
		];
		spots.forEach((p, i) => {
			m.compose(new Vector3(...p), q.setFromAxisAngle(up, i), one);
			this.object.setMatrixAt(i, m);
			this.object.setColorAt(i, new Color(GLASS[i % GLASS.length]!));
		});
		this.object.name = 'bottles';
		this.object.castShadow = true;
		this.object.computeBoundingSphere();
	}

	update(frame: Frame, far: number): void {
		this.object.count = Math.round(this.most * sittingNow(frame.air));
		// Nobody can make out a bottle from farther away.
		this.object.visible = far < 170 && this.object.count > 0;
	}

	dispose(): void {
		this.object.geometry.dispose();
		(this.object.material as MeshStandardMaterial).dispose();
		this.object.dispose();
	}
}
