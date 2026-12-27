// The numbers a room's materials share, and how they follow the city's sun and sky.
import { Color, Matrix3, Matrix4, type Texture, Vector3, Vector4 } from 'three';
import type { Air } from '../part';
import type { Light } from '../sky/light';
import { sky } from '../sky/uniforms';
import { MOST, PILLARS } from './glass.glsl';
import type { Window } from './contract';
import type { Stand } from './stand';

export const roomUniforms = () => ({
	uToRoom: { value: new Matrix4() },
	uTurnRoom: { value: new Matrix3() },
	uRoomEye: { value: new Vector3() },
	uGridMin: { value: new Vector3() },
	uGridSize: { value: new Vector3(1, 1, 1) },
	uRoomLow: { value: new Vector3() },
	uRoomHigh: { value: new Vector3() },
	uMirrorAt: { value: new Vector3() },
	uMirrorKey: { value: 1 },
	/** 1 once the picture for reflections is taken. */
	uMirrored: { value: 0 },
	tRoomLight: { value: null as Texture | null },
	uCell: { value: 1 },
	/** Undoes the shade the city's ambient occlusion lays on everything under a roof. */
	uRoofed: { value: 1 },
	uSunCount: { value: 0 },
	uSunWindow: { value: Array.from({ length: MOST * 4 }, () => new Vector4()) },
	uPillarCount: { value: 0 },
	uPillar: { value: Array.from({ length: PILLARS }, () => new Vector4()) },
	uSunWay: { value: new Vector3(0, 1, 0) },
	uSunLight: { value: new Color() },
	uDust: { value: 0.0035 },
	uOutSky: { value: new Color() },
	uOutLand: { value: new Color() },
	/** What a lamp's candela is in the city's units now, per group. */
	uLamps: { value: 0 },
	uCandles: { value: 0 }
});
export type RoomUniforms = ReturnType<typeof roomUniforms>;

export const HEADS = { flat: 0, round: 1, point: 2 } as const;
export const PANE = { clear: 0, crown: 1, stained: 2 } as const;

export type Outside = {
	sky: Color;
	land: Color;
	/** Sunlight (or moonlight) on a surface square to it. */
	sun: Color;
	dir: Vector3;
	/** City units per lux for a lamp: the city lifts its nights, so a lamp counts more there. */
	lux: number;
};
export const newOutside = (): Outside => ({
	sky: new Color(),
	land: new Color(),
	sun: new Color(),
	dir: new Vector3(0, 1, 0),
	lux: 1e-4
});

/** By day the sun has 100,000 lux and 9 units; at night a street lamp's 15 lux have about 0.3. */
const luxAt = (night: number) => 1e-4 * 160 ** Math.min(Math.max(night, 0), 1);

export function outsideOf(light: Light, air: Air, out: Outside): Outside {
	const shut = light.lid;
	out.sky.copy(sky.uFill.value).lerp(sky.uGrey.value, shut);
	const flash = air.flash * 1.6;
	out.sky.r += flash * 0.72;
	out.sky.g += flash * 0.84;
	out.sky.b += flash;
	out.land.copy(sky.uBounce.value);
	out.sun.copy(light.sun.color).multiplyScalar(light.sun.intensity);
	out.dir.copy(light.dir);
	out.lux = luxAt(air.night);
	return out;
}

const way = new Vector3();
const muches = new Float64Array(MOST + 1);
const order = new Int32Array(MOST + 1);

/** The windows the sun shines through now, the widest open to it first. */
export function aimSun(
	u: RoomUniforms,
	stand: Stand,
	windows: readonly Window[],
	o: Outside
): void {
	way.copy(o.dir).transformDirection(stand.toRoom);
	u.uSunWay.value.copy(way);
	u.uSunLight.value.copy(o.sun);
	u.uOutSky.value.copy(o.sky);
	u.uOutLand.value.copy(o.land);
	let count = 0;
	if (way.y > 0.01 && o.sun.r + o.sun.g > 0.002)
		for (let i = 0; i < windows.length; i++) {
			const { out, w, h } = windows[i]!;
			const facing = out[0] * way.x + out[1] * way.z;
			if (facing <= 0.03) continue;
			const much = facing * w * h;
			// Sorted in as they come; the least of too many falls off the end.
			let k = Math.min(count, MOST);
			while (k > 0 && muches[k - 1]! < much) {
				muches[k] = muches[k - 1]!;
				order[k] = order[k - 1]!;
				k--;
			}
			muches[k] = much;
			order[k] = i;
			count = Math.min(count + 1, MOST);
		}
	u.uSunCount.value = count;
	for (let k = 0; k < count; k++) {
		const i = order[k]!;
		const g = windows[i]!;
		const at = u.uSunWindow.value;
		at[k * 4]!.set(...g.at, HEADS[g.head]);
		at[k * 4 + 1]!.set(g.out[0], g.out[1], g.w, 0);
		at[k * 4 + 2]!.set(...g.tint, g.h);
		at[k * 4 + 3]!.set(PANE[g.glass ?? 'clear'], i, g.lights ?? 1, g.veil ?? 0.1);
	}
}
