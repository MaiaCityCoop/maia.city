// Counts what is wrong with the real roofs while they are baked. The map they come from is not in
// the repository, so the bake writes the count into the file it ships and a gate reads it there.
import type { House, Shell } from './buildings';
import { heightAt, type Roof } from './roof';

export type RoofCount = { roofs: number; wrong: number; bare: number; steep: number };

/** The share of the roof's area whose pitch is neither the planned one nor a flat top. */
export function wrongPitch(roof: Roof, slope: number): number {
	let wrong = 0;
	let all = 0;
	for (let i = 0; i < roof.index.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((k) => {
			const v = roof.index[i + k]!;
			return [roof.xz[v * 2]!, roof.h[v]!, roof.xz[v * 2 + 1]!] as const;
		}) as unknown as [number[], number[], number[]];
		const u = [0, 1, 2].map((k) => b[k]! - a[k]!);
		const w = [0, 1, 2].map((k) => c[k]! - a[k]!);
		const ny = u[2]! * w[0]! - u[0]! * w[2]!;
		const flat = Math.hypot(u[1]! * w[2]! - u[2]! * w[1]!, u[0]! * w[1]! - u[1]! * w[0]!);
		const size = Math.abs(ny) / 2;
		if (size < 0.02) continue;
		const pitch = flat / Math.abs(ny);
		all += size;
		const top = Math.min(a[1]!, b[1]!, c[1]!) > roof.top - 0.05;
		if (Math.abs(pitch - slope) > 0.12 && !(top && pitch < 0.05)) wrong += size;
	}
	return wrong / all;
}

/** Area in plan, and how much of it faces down. */
function plan({ xz, index }: Roof): { all: number; down: number } {
	let all = 0;
	let down = 0;
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i]! * 2, index[i + 1]! * 2, index[i + 2]! * 2];
		const up =
			((xz[b + 1]! - xz[a + 1]!) * (xz[c]! - xz[a]!) -
				(xz[b]! - xz[a]!) * (xz[c + 1]! - xz[a + 1]!)) /
			2;
		all += Math.abs(up);
		if (up < 0) down -= up;
	}
	return { all, down };
}

/** Roofs of the old town, and how many lose their pitch, leave their house bare or grow too tall. */
export function countRoofs(houses: ReadonlyMap<Shell, House>): RoofCount {
	const count = { roofs: 0, wrong: 0, bare: 0, steep: 0 };
	for (const [s, h] of houses) {
		if (!s.core || h.kind !== 'pitched' || !h.plan) continue;
		count.roofs++;
		const { all, down } = plan(h.roof);
		if (all < s.size * 0.97 || down > 0.01 * s.size) count.bare++;
		// A mansard changes its pitch on purpose; its top must still be where its plan puts it.
		if (h.plan.bends) {
			if (Math.abs(h.roof.top - heightAt(h.plan, h.roof.reach)) > 0.01) count.wrong++;
		} else if (wrongPitch(h.roof, h.plan.slope) > 0.2) count.wrong++;
		if (h.roof.top > 9.5) count.steep++;
	}
	return count;
}
