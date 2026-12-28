// The streets with everybody on them on a card of paper, built once around the place a phone's page
// opened at and once whole, as a computer has them: whatever a phone draws anywhere is held against
// what the computer has there.
import { type PerspectiveCamera, Matrix4, PerspectiveCamera as Camera, Vector3 } from 'three';
import { type HeightMeta, heightField } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import { load } from '../../city/pack';
import { airFor } from '../../engine/air';
import { type Drawn as Bodies, layStreets } from '../../engine/guest/streets';
import type { Street } from '../../engine/move/street';
import { landOf, openNorth, readMap } from '../../engine/opening';
import type { Frame, Part, Turn } from '../../engine/part';
import type { Kit } from '../../engine/parts';
import { made } from '../../engine/render/queue';
import type { Small } from '../../engine/small';
import type { PartName } from '../../engine/solid/register';
import { DAY, sunAt } from '../../engine/sun';
import type { Fleet } from '../../engine/traffic/fleet';
import type { Model } from '../../engine/traffic/models/library';
import type { Place } from '../../engine/traffic/parked';
import { TRAMS, VEHICLES } from '../../engine/traffic/sim/state';
import type { World } from '../../engine/traffic/sim/world';
import { onDisk } from '../../film/weight/count';

export type At = readonly [x: number, z: number];
/** Where the page opens, and where one goes from there: all of them farther than it reached. */
export const HOME: At = [0, 40];
export const AWAY: Readonly<Record<string, At>> = {
	Giesing: [90, 2700],
	Schwabing: [330, -1980],
	Isartor: [845, 330],
	Ostbahnhof: [2080, 1290]
};
export const opened = ([x, z]: At): Small => ({ rung: 'pocket', x, z });

export async function mapOf(): Promise<Pick<Kit, 'baked' | 'height' | 'walls'>> {
	const files = onDisk();
	const baked = await readMap(files);
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), false);
	return { baked, height, walls: new Walls(readOutlines(baked.buildings.arrays)) };
}

/** The same map as a phone's page has it that was opened at a place: what is planted far from there
 * is cut out of it. */
export function pageOf<K extends Pick<Kit, 'baked' | 'height' | 'walls'>>(kit: K, small: Small): K {
	const { props, water: _, ...rest } = kit.baked;
	const baked = { ...rest, props: { ...props } };
	const left: ReadonlySet<PartName> = new Set(['Isar walk, north']);
	made(openNorth({ ...kit, baked, left, small } as unknown as Kit, kit.walls.list, []));
	return { ...kit, baked };
}

/** The frame somebody sees who stands somewhere, or hovers over it, at a second and an hour. */
export function sees([x, z]: At, height: Kit['height'], more: Partial<Look> = {}): Frame {
	const { above = 1.7, time = 1200, hour = 14, yaw = 0, dt = 1 / 30 } = more;
	const camera: PerspectiveCamera = new Camera(42, 402 / 714, 0.3, 9000);
	const ground = height(x, z);
	camera.position.set(x, ground + above, z);
	const look = new Vector3(x + Math.sin(yaw) * 10, ground, z - Math.cos(yaw) * 10);
	camera.lookAt(look);
	camera.updateMatrixWorld();
	const sun = sunAt(DAY.summer, hour);
	const air = airFor('summer', 'clear', hour, sun);
	return { dt, time, camera, look, above, sun, air, quality: 'low' };
}
type Look = { above: number; time: number; hour: number; yaw: number; dt: number };

export type Streets = Part & Bodies & { street: Street; road: { world: World; parked: Place[] } };
/** Takes work to its end, and notes the milliseconds of each of its pieces. */
export function timed<T>(work: Generator<unknown, T>, pieces: number[] = []): T {
	for (;;) {
		const from = performance.now();
		const { done, value } = work.next();
		pieces.push(performance.now() - from);
		if (done) return value;
	}
}

/** The traffic of a city, with the fleet that draws it. */
export function streetsOf(
	kit: Pick<Kit, 'baked' | 'height' | 'walls'>,
	small?: Small,
	turn?: Turn,
	pieces?: number[]
): Streets {
	return timed(layStreets({ ...kit, small, turn } as Kit), pieces) as unknown as Streets;
}

const matrix = new Matrix4();
type Drawn = { x: number; z: number; what: string; left: boolean };
/** What a fleet draws in this picture: which body stands where, and in which colour. */
export function drawnBy({ drawn: { fleet } }: Streets): Drawn[] {
	const { mesh, cards } = fleet;
	const out: Drawn[] = [];
	for (let id = 0; id < mesh.maxInstanceCount; id++) {
		if (!known(fleet, id) || !mesh.getVisibleAt(id)) continue;
		const e = mesh.getMatrixAt(id, matrix).elements;
		const at = cards.at(id);
		const model = (fleet as unknown as { model: Model[] }).model[id]!;
		const left = id >= DRIVEN && LEFT.has(model);
		// Its number says how dirty a thing is. What people have left has it by the order in which it
		// was found, and a phone finds only what is near.
		const own = left ? 0 : cards.data[at + 7]!;
		const looks = [...cards.data.subarray(at, at + 3), own, cards.data[at + 9]!];
		const spot = [e[12]!, e[14]!, e[8]!, e[10]!].map((n) => n.toFixed(2));
		out.push({
			...{ x: e[12]!, z: e[14]!, left },
			what: `${mesh.getGeometryIdAt(id)} ${spot} ${looks.map((n) => n.toFixed(3))}`
		});
	}
	return out;
}
/** The bodies of those who drive come first; and what people leave on the pavements. */
const DRIVEN = VEHICLES + TRAMS * 4;
const LEFT: ReadonlySet<Model> = new Set(['bike left', 'kick', 'scooter']);
const known = ({ mesh }: Fleet, id: number) => id < mesh.instanceCount;

/** Whether one of a tram's sections is drawn with its middle at a place. */
export function tramAt({ drawn: { fleet } }: Streets, x: number, z: number): boolean {
	for (let id = VEHICLES; id < DRIVEN; id++) {
		if (!known(fleet, id) || !fleet.mesh.getVisibleAt(id)) continue;
		const e = fleet.mesh.getMatrixAt(id, matrix).elements;
		if (Math.abs(e[12]! - x) + Math.abs(e[14]! - z) < 0.01) return true;
	}
	return false;
}

/** Those of them within so many metres, in an order of their own. */
export const near = (list: readonly Drawn[], [x, z]: At, metres: number): string[] =>
	list
		.filter((d) => Math.hypot(d.x - x, d.z - z) < metres)
		.map(({ what }) => what)
		.sort();
