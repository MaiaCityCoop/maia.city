// The ways in to the stations nobody has built below yet: the mapped stairs with their wall, the
// letters on a post and the station's plate with its lines. One sees the stairs go down into a lit
// passage, but may not walk there: behind them is nothing yet.
import {
	type BufferGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	type Vector3
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Indoors } from '../move/space';
import type { V2, V3 } from '../rooms/contract';
import { joined, Sheet } from '../rooms/shapes';
import { weathered } from '../surface';
import { nameplate } from './boards';
import type { Ways } from './data';
import { cube, GRANITE, plate, type Uv } from './entrances';
import type { Mouth } from './plan';
import { beam, pipe } from './stations/parapets';
import { letter, lettered } from './stations/signs';
import { pitOf } from './pit';
import { FOOT, POST, postOf, solidsOf, THICK, WALL } from './rims';

/** Metres from the eye within which one looks down the stairs. */
const SEES = 45;
const [SHEET, ROW] = [2048, 128];
/** Rows at the foot of the second column that hold both letters. */
const LETTERS = 2;

/** The four corners of an opening, as one goes down: top left, top right, foot right, foot left. */
export function ringOf({ top, down, run, wide }: Mouth): [V2, V2, V2, V2] {
	const at = (on: number, right: number): V2 => [
		top[0] + down[0] * on - down[1] * right,
		top[1] + down[1] * on + down[0] * right
	];
	return [at(0, -wide / 2), at(0, wide / 2), at(run, wide / 2), at(run, -wide / 2)];
}

/** Where the plates and the letters lie on their picture. */
function atlas(stations: number) {
	const rows = Math.max(Math.ceil(stations / 2), stations + LETTERS - Math.ceil(stations / 2));
	const high = rows * ROW;
	const first = rows;
	const spot = (i: number): [number, number] =>
		i < first ? [0, i * ROW] : [SHEET / 2, (i - first) * ROW];
	const uv = (x: number, y: number, w: number, h: number): Uv => [
		x / SHEET,
		1 - (y + h) / high,
		(x + w) / SHEET,
		1 - y / high
	];
	const of = (system: 'u' | 's'): [number, number] => [
		SHEET / 2 + (system === 'u' ? 0 : 2 * ROW),
		high - LETTERS * ROW
	];
	return {
		...{ high, spot, of },
		plate: (i: number) => uv(...spot(i), SHEET / 2, ROW),
		letter: (system: 'u' | 's') => uv(...of(system), 2 * ROW, 2 * ROW)
	};
}

export class Mouths implements Indoors {
	readonly object = new Group();
	private readonly list: { mouth: Mouth; ring: [V2, V2, V2, V2]; pit: Mesh; hole: Mesh }[];
	private readonly owned: { dispose(): void }[] = [];
	private readonly rims;

	constructor(
		private readonly ways: Ways,
		private readonly height: HeightAt
	) {
		this.object.name = 'ways in to the other stations';
		// Drawn before the ground, as the floors of the built stations are.
		const [pits, sheets] = [new Group(), new Group()];
		[pits.renderOrder, sheets.renderOrder] = [-20, -10];
		this.object.add(pits, sheets);
		const tiles = weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), {
			...{ soak: 0, snow: false },
			// Lamps burn down there by day and by night; from the dusk on they are what one sees.
			glow: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.75 * uNight);'
		});
		const unseen = new MeshBasicMaterial({ colorWrite: false });
		this.owned.push(tiles, unseen);
		this.list = ways.mouths.map((mouth) => {
			const [pit, hole] = [new Mesh(pitOf(mouth), tiles), new Mesh(this.lid(mouth), unseen)];
			for (const mesh of [pit, hole]) {
				mesh.matrixAutoUpdate = mesh.visible = false;
				this.owned.push(mesh.geometry);
			}
			pits.add(pit);
			sheets.add(hole);
			return { mouth, ring: ringOf(mouth), pit, hole };
		});
		this.rims = solidsOf(this.list.map(({ mouth, ring }) => ({ ...mouth, ring })));
		if (this.list.length) this.above();
	}

	/** An unseen sheet a hand over the pavement: it keeps the ground out of the opening. */
	private lid(mouth: Mouth): BufferGeometry {
		const sheet = new Sheet();
		const [tl, tr, br, bl] = ringOf(mouth);
		const rows = 8;
		const at = (a: V2, b: V2, t: number): V3 => {
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			return [x, Math.max(this.height(x, z), mouth.y - 0.2) + 0.05, z];
		};
		for (let i = 0; i < rows; i++) {
			const [t, u] = [i / rows, (i + 1) / rows];
			const four = [at(tl, bl, t), at(tr, br, t), at(tr, br, u), at(tl, bl, u)];
			const flat = four.map((): V2 => [0, 0]);
			sheet.face(four, flat).face([...four].reverse(), flat);
		}
		return sheet.geometry();
	}

	/** Walls, rails, posts and signs of all of them: three meshes. */
	private above(): void {
		const { stations } = this.ways.times;
		const picture = atlas(stations.length);
		const [stone, signs] = [new Sheet(), new Sheet()];
		const steel: BufferGeometry[] = [];
		for (const { mouth, ring } of this.list) {
			const [tl, tr, br, bl] = ring;
			const top = mouth.y + WALL;
			const low = Math.min(...ring.map(([x, z]) => this.height(x, z))) - FOOT;
			for (const [a, b] of [
				[tl, bl],
				[bl, br],
				[br, tr]
			] as const) {
				beam(stone, a, b, [low, top], THICK);
				steel.push(pipe([a[0], top + 0.1, a[1]], [b[0], top + 0.1, b[1]], 0.024));
			}
			const [dx, dz] = mouth.down;
			const foot = postOf({ ...mouth, ring });
			const head = mouth.y + POST;
			steel.push(pipe([foot[0], mouth.y - 0.3, foot[1]], [foot[0], head, foot[1]], 0.045));
			const station = stations[mouth.station]!;
			let y = head;
			for (const system of ['s', 'u'] as const) {
				if (!station[system].length) continue;
				cube(signs, [foot[0], y, foot[1]], 0.62, [dx, dz], picture.letter(system));
				y += 0.7;
			}
			// On the outside of the far wall, for whoever comes from there.
			const long = Math.min(mouth.wide - 0.1, 2.6);
			const out = mouth.run + THICK + 0.012;
			const on = (s: number): V2 => [
				mouth.top[0] + dx * out - dz * s,
				mouth.top[1] + dz * out + dx * s
			];
			const high: V2 = [top - 0.16 - long / 8, top - 0.16];
			plate(signs, on(long / 2), on(-long / 2), high, picture.plate(mouth.station));
		}
		this.stand(stone.geometry(), new MeshStandardMaterial({ color: 0x8d8b86, roughness: 0.78 }), {
			colour: GRANITE.colour
		});
		const metal = { color: 0xb4b6b8, roughness: 0.34, metalness: 1 };
		this.stand(joined(steel), new MeshStandardMaterial(metal), { soak: 0 });
		const map = this.picture(picture);
		this.stand(signs.geometry(), new MeshStandardMaterial({ map, roughness: 0.3 }), {
			...{ soak: 0, snow: false },
			glow: 'totalEmissiveRadiance += diffuseColor.rgb * (0.02 + 1.3 * uNight);'
		});
	}

	private stand(
		shape: BufferGeometry,
		material: MeshStandardMaterial,
		how: Parameters<typeof weathered>[1]
	): void {
		const mesh = new Mesh(shape, weathered(material, how));
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		this.object.add(mesh);
		this.owned.push(shape, material);
	}

	private picture({ high, spot, of }: ReturnType<typeof atlas>) {
		const map = lettered(SHEET, high, (c) => {
			this.ways.times.stations.forEach((station, i) =>
				nameplate(c, station, [...spot(i), SHEET / 2, ROW])
			);
			for (const system of ['u', 's'] as const) {
				const [x, y] = of(system);
				const edge = system === 'u' ? 0 : 14;
				c.fillStyle = system === 'u' ? '#0a57a4' : '#ffffff';
				c.fillRect(x, y, 2 * ROW, 2 * ROW);
				letter(c, system, x + edge, y + edge, 2 * ROW - 2 * edge);
			}
		});
		if (map) this.owned.push(map);
		return map;
	}

	/** Opens the stairs one looks down from the street. */
	look(eye: Vector3, on: boolean): void {
		for (const { mouth, pit, hole } of this.list) {
			const [x, z] = [
				mouth.top[0] + (mouth.down[0] * mouth.run) / 2,
				mouth.top[1] + (mouth.down[1] * mouth.run) / 2
			];
			const near = Math.hypot(eye.x - x, eye.z - z) < SEES && Math.abs(eye.y - mouth.y) < SEES;
			pit.visible = hole.visible = on && near && eye.y > mouth.y + 0.06;
		}
	}

	floor(): null {
		return null;
	}

	/** The walls round the stairs and the posts. */
	solids = () => this.rims;

	/** False over the stairs: nobody walks down into a station that is not there. */
	free(x: number, y: number, z: number): boolean | null {
		for (const { mouth } of this.list) {
			if (Math.abs(y - mouth.y) > 1.2) continue;
			const [px, pz] = [x - mouth.top[0], z - mouth.top[1]];
			const on = px * mouth.down[0] + pz * mouth.down[1];
			if (on < 0.25 || on > mouth.run + THICK) continue;
			if (Math.abs(pz * mouth.down[0] - px * mouth.down[1]) < mouth.wide / 2 + THICK) return false;
		}
		return null;
	}

	dispose(): void {
		for (const it of this.owned) it.dispose();
	}
}
