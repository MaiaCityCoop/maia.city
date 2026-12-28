// Signals beside the tracks: a dark board with its lamps on a mast, most of them red, some white
// low ones for shunting, and grey boxes with cables beside them. Nothing on them can be read.
import type { HeightAt } from '../../../city/height';
import { type Form, type Stuff, unit, type V3 } from '../kit/form';
import type { Net } from './net';
import { along, spot, type Track } from './tracks';

const POLE: Stuff = { kind: 'plain', colour: 0x8b8f8e, rough: 0.6 };
const FACE: Stuff = { kind: 'plain', colour: 0x17191b, rough: 0.6 };
const BOX: Stuff = { kind: 'plain', colour: 0x9b9c94, rough: 0.7 };
/** Lamps that burn day and night have no roughness: skin.ts knows them by it. */
const lit = (colour: number): Stuff => ({ kind: 'lamp', colour, rough: 0 });

type Way = { x: number; y: number; z: number; ux: number; uz: number };

function board(f: Form, w: Way, colour: number, low: boolean): void {
	f.place = ([a, y, r]: V3): V3 => [w.x + w.ux * a - w.uz * r, w.y + y, w.z + w.uz * a + w.ux * r];
	if (low) {
		f.of(FACE).box([-0.1, 0, -0.22], [0.1, 0.62, 0.22]);
		f.of(lit(0xffffff));
		for (const [y, r] of [
			[0.16, -0.12],
			[0.42, 0.12]
		] as const)
			lamp(f, y, r, 0.045);
		return;
	}
	f.of(POLE).box([-0.06, -0.3, -0.06], [0.06, 4.6, 0.06]);
	f.box([0.06, 0.3, -0.18], [0.1, 4.4, -0.14]).box([0.06, 0.3, 0.14], [0.1, 4.4, 0.18]);
	for (let y = 0.6; y < 4.4; y += 0.32) f.box([0.07, y, -0.16], [0.09, y + 0.025, 0.16]);
	f.of(FACE).box([-0.16, 3.7, -0.34], [0.04, 5.2, 0.34]);
	f.box([-0.42, 4.92, -0.12], [-0.16, 4.94, 0.12]).box([-0.42, 4.42, -0.12], [-0.16, 4.44, 0.12]);
	f.of(lit(colour));
	lamp(f, colour === 0xff1a08 ? 4.8 : 4.3, 0, 0.09);
}

/** A round lamp as an octagon that looks against the way of the train. */
function lamp(f: Form, y: number, r: number, size: number): void {
	const p = (k: number): V3 => {
		const a = ((k + 0.5) / 8) * Math.PI * 2;
		return [-0.165, y + Math.sin(a) * size, r + Math.cos(a) * size];
	};
	f.quad(p(0), p(1), p(2), p(3)).quad(p(0), p(3), p(4), p(7)).quad(p(7), p(4), p(5), p(6));
	f.quad(p(3), p(2), p(1), p(0)).quad(p(7), p(4), p(3), p(0)).quad(p(6), p(5), p(4), p(7));
}

type Making = Generator<void, void>;
export function* signals(f: Form, tracks: readonly Track[], net: Net, land: HeightAt): Making {
	const here = spot();
	for (const [n, track] of tracks.entries()) {
		if (n % 8 === 7) yield;
		if (track.long < 160) continue;
		for (let d = 70 + ((n * 83) % 150), k = 0; d < track.long - 30; d += 380, k++) {
			const back = (n + k) % 2 === 0;
			along(track, d, here);
			const [ux, , uz] = unit([back ? -here.ux : here.ux, 0, back ? -here.uz : here.uz]);
			// Always to the right of the track, clear of what passes.
			const off = 2.5;
			const [x, z] = [here.x - uz * off, here.z + ux * off];
			if (net.near(x, z, n) < 1.95) continue;
			const w: Way = { x, z, y: land(x, z) + 0.1, ux, uz };
			board(f, w, (n * 7 + k) % 5 === 0 ? 0x18ff62 : 0xff1a08, track.wood);
			f.of(BOX).box([1.1, -0.2, -0.2], [1.75, 0.72, 0.22]);
		}
	}
	f.place = null;
}
