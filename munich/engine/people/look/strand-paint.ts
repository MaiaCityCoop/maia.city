// Paints the locks of hair by code, hair by hair, once at the start: every card on a head shows one
// of them (measured/hair-locks.ts). Four numbers a point: how much hair covers it, how light that
// hair is, how high it lies in its lock, and how far its shine is shifted along it. The smaller
// copies are made here too, because hair must stay as full as it is when it gets small.
import { type Lock, LOCKS } from '../measured/hair-locks';
import { curls } from './strand-curls';
import { ground, KINDS, lock } from './strand-kinds';
import { type Sheet, TALL, WIDE } from './strand-sheet';

export type Level = { data: Uint8Array; width: number; height: number };

/** No lock is lighter or deeper than another as a whole, or cards would show as patches. */
function level(what: Float32Array, cover: Float32Array, wanted: number): void {
	let [sum, all] = [0, 0];
	for (let i = 0; i < what.length; i++) {
		sum += what[i]! * cover[i]!;
		all += cover[i]!;
	}
	const off = wanted - sum / all;
	for (let i = 0; i < what.length; i++) what[i]! += off;
}

function sheetOf(name: Lock): Sheet {
	const size = WIDE * TALL;
	const s: Sheet = {
		cover: new Float32Array(size),
		tone: new Float32Array(size).fill(0.5),
		high: new Float32Array(size).fill(0.4),
		shift: new Float32Array(size).fill(0.5)
	};
	const seed = LOCKS.indexOf(name) + 3;
	const kind = KINDS[name];
	if (kind) lock(s, kind, seed);
	else if (name === 'ground') ground(s, seed);
	else curls(s, seed, name.startsWith('tight'));
	level(s.tone, s.cover, 0.5);
	level(s.high, s.cover, 0.6);
	return s;
}

/** Half as wide and half as tall; hair counts by how much of it there is. */
function halved(s: Sheet, w: number, h: number): Sheet {
	const [nw, nh] = [Math.max(w >> 1, 1), Math.max(h >> 1, 1)];
	const make = () => new Float32Array(nw * nh);
	const out: Sheet = { cover: make(), tone: make(), high: make(), shift: make() };
	for (let y = 0; y < nh; y++)
		for (let x = 0; x < nw; x++) {
			let [sum, tone, high, shift, plain] = [0, 0, 0, 0, 0];
			for (const j of [y * 2, Math.min(y * 2 + 1, h - 1)])
				for (const i of [x * 2, Math.min(x * 2 + 1, w - 1)]) {
					const o = j * w + i;
					const much = s.cover[o]! + 1e-4;
					sum += s.cover[o]!;
					plain += much;
					tone += s.tone[o]! * much;
					high += s.high[o]! * much;
					shift += s.shift[o]! * much;
				}
			const o = y * nw + x;
			out.cover[o] = sum / 4;
			out.tone[o] = tone / plain;
			out.high[o] = high / plain;
			out.shift[o] = shift / plain;
		}
	return out;
}

/** How much more cover a small copy needs so that as many of its points are hair as in the first. */
function fuller({ cover }: Sheet, wanted: number, most: number): number {
	const own = Float32Array.from(cover).sort();
	const at = own[Math.min(Math.max(Math.round(own.length * (1 - wanted)), 0), own.length - 1)]!;
	return Math.min(Math.max(0.5 / Math.max(at, 1e-3), 0.6), most);
}

/** All locks, one after the other, at every size down to a single point. */
export function paintStrands(): Level[] {
	const levels: Level[] = [];
	for (let [w, h] = [WIDE, TALL]; ; [w, h] = [Math.max(w >> 1, 1), Math.max(h >> 1, 1)]) {
		levels.push({ data: new Uint8Array(w * h * LOCKS.length * 4), width: w, height: h });
		if (w * h === 1) break;
	}
	LOCKS.forEach((name, n) => {
		let s = sheetOf(name);
		const wanted = s.cover.reduce((sum, c) => sum + (c > 0.5 ? 1 : 0), 0) / s.cover.length;
		levels.forEach(({ data, width, height }, l) => {
			if (l) s = halved(s, levels[l - 1]!.width, levels[l - 1]!.height);
			// A single hair may go; it must not grow into a wire.
			const more = l && name !== 'ground' ? fuller(s, wanted, name === 'single' ? 1.2 : 2.4) : 1;
			const from = n * width * height * 4;
			for (let i = 0; i < width * height; i++) {
				data[from + i * 4] = Math.round(Math.min(s.cover[i]! * more, 1) * 255);
				data[from + i * 4 + 1] = Math.round(Math.min(Math.max(s.tone[i]!, 0), 1) * 255);
				data[from + i * 4 + 2] = Math.round(Math.min(Math.max(s.high[i]!, 0), 1) * 255);
				data[from + i * 4 + 3] = Math.round(Math.min(Math.max(s.shift[i]!, 0), 1) * 255);
			}
		});
	});
	return levels;
}
