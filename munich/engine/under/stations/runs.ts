// The straight pieces of a floor's walls, for whatever hangs on them or stands before them, and
// surfaces that shine by themselves: a shop window, a lit board, a screen.
import type { MeshPhysicalMaterial } from 'three';
import { type BufferGeometry, Matrix4 } from 'three';
import { within } from '../../../city/outlines';
import type { RoomKit, Surface, V2 } from '../../rooms/contract';
import type { Ways } from '../data';
import type { Cell } from '../plan';
import { type Built, wallsOf } from './plain';
import { wellFrame } from './shape';

/** From its left end to its right one, as one reads it from the room. */
export type Run = {
	a: V2;
	long: number;
	/** Unit way along it and into the room. */
	u: V2;
	n: V2;
	/** Whether it goes round something that stands inside the floor. */
	inner: boolean;
	/** Its foot, below the floor for a wall behind the tracks, and its height. */
	low: number;
	high: number;
	at(s: number, out?: number): V2;
};

export function runsOf(b: Built, ways: Ways, cell: Cell, least: number): Run[] {
	const out: Run[] = [];
	const { walls } = wallsOf(b, ways, cell);
	for (let i = 0; i < walls.length; ) {
		const first = walls[i]!;
		const turn = Math.atan2(first.b[1] - first.a[1], first.b[0] - first.a[0]);
		let last = first;
		for (i++; i < walls.length; i++) {
			const next = walls[i]!;
			const bend = Math.atan2(next.b[1] - next.a[1], next.b[0] - next.a[0]) - turn;
			if (Math.hypot(next.a[0] - last.b[0], next.a[1] - last.b[1]) > 0.02) break;
			if (Math.abs(Math.sin(bend)) > 0.015 || next.low !== first.low) break;
			last = next;
		}
		const { a } = first;
		const long = Math.hypot(last.b[0] - a[0], last.b[1] - a[1]);
		if (long < least || first.low > 0.01) continue;
		const u: V2 = [(last.b[0] - a[0]) / long, (last.b[1] - a[1]) / long];
		const n: V2 = [-u[1], u[0]];
		const at = (s: number, off = 0): V2 => [
			a[0] + u[0] * s + n[0] * off,
			a[1] + u[1] * s + n[1] * off
		];
		const behind = b.turn.back(at(long / 2, -0.4));
		const inner = cell.area.holes.some((h) => within(h, ...behind));
		out.push({ a, long, u, n, inner, low: first.low, high: first.high, at });
	}
	return out;
}

const move = new Matrix4();
/** Puts something built with its back at z 0, x to the right and z into the room, on a wall. */
export function onWall(g: BufferGeometry, { u, n, at }: Run, s: number): BufferGeometry {
	const [x, z] = at(s);
	return g.applyMatrix4(
		move.set(
			...([u[0], 0, n[0], x] as const),
			0,
			1,
			0,
			0,
			...([u[1], 0, n[1], z] as const),
			0,
			0,
			0,
			1
		)
	);
}

/** A surface that sends out light: `glsl` may change `shine`, the colour times lux over pi. */
export function shining(kit: RoomKit, s: Surface, glsl: string): MeshPhysicalMaterial {
	const m = kit.surface(s);
	const before = m.onBeforeCompile;
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, renderer) => {
		before.call(m, shader, renderer);
		const known = shader.fragmentShader.includes('uniform float uCandles;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>${known ? '' : '\nuniform float uCandles;'}`)
			.replace(
				'#include <emissivemap_fragment>',
				`#include <emissivemap_fragment>
				{ vec3 shine = vec3(0.0); ${glsl}
				totalEmissiveRadiance += shine * uCandles; }`
			);
	};
	m.customProgramCacheKey = () => key + glsl;
	return m;
}

/** Whether a stair or a hole in the floor lies before a place on a wall. */
export function stairBefore(b: Built, run: Run, s: number): boolean {
	return [...b.wells.up, ...b.wells.down].some((w) => {
		const { at, up, run: long } = wellFrame(w, b.turn, b.floor.y);
		const [x0, z0] = at(0, 0);
		return [0.3, 1.2].some((off) =>
			[-0.6, 0.6].some((d) => {
				const [x, z] = run.at(s + d, off);
				const along = (x - x0) * up[0] + (z - z0) * up[1];
				const aside = Math.abs((z - z0) * up[0] - (x - x0) * up[1]);
				return along > -0.8 && along < long + 0.5 && aside < w.wide / 2 + 0.25;
			})
		);
	});
}
