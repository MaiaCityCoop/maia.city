// All movements of the halls as one table of poses, and what the clock and the shader know of each:
// how it runs, how high its seat is, which small picture stands for it far away.
import { bandClips } from './band/poses';
import { type Key, momentOf, STANCE } from './keys';
import { type Moment, settle } from './limbs';
import * as seated from './seated';
import * as standing from './standing';

/** Seconds of a slot: four bars of a waltz, or eight of a march. All that takes its time takes one. */
export const SLOT = 7.5;
/** Seconds after which every movement has come round; a day is 96 of them. */
export const ROUND = 900;
/** `loop` goes round by itself, `slot` once in a slot, `beat` with the music, `step` by metres. */
export type Mode = 'loop' | 'slot' | 'beat' | 'step';
/** What one sees of it from far away. */
export type Far = 'sit' | 'raise' | 'stand' | 'high' | 'work';
export type Clip = {
	name: string;
	row: number;
	poses: number;
	/** Seconds of a round, or metres. */
	round: number;
	mode: Mode;
	stance: keyof typeof STANCE;
	far: Far;
};
type Source = Omit<Clip, 'row'> & { at: (phase: number) => Moment };

type Rest = readonly [name: string, mode: Mode, round: number, poses: number, far: Far];
const of =
	(stance: keyof typeof STANCE) =>
	(make: (p: number) => Key, [name, mode, round, poses, far]: Rest): Source => ({
		...{ name, mode, round, poses, far, stance },
		at: (p) => momentOf(make(p), STANCE[stance])
	});
const [sit, bench, floor] = [of('sit'), of('bench'), of('floor')];
const BAR = 3.75;

export const SOURCES: Source[] = [
	sit(seated.listen, ['listen', 'loop', 11.25, 24, 'sit']),
	sit(seated.hold, ['hold', 'loop', 9, 32, 'sit']),
	sit(seated.talk, ['talk', 'loop', 7.5, 32, 'sit']),
	sit(seated.cheek, ['cheek', 'loop', 12, 8, 'sit']),
	sit(seated.sleep, ['sleep', 'loop', 4.5, 8, 'sit']),
	sit(seated.eat, ['eat', 'loop', 7.5, 32, 'sit']),
	sit(seated.tell, ['tell', 'slot', SLOT, 48, 'sit']),
	sit(seated.laugh, ['laugh', 'slot', SLOT, 64, 'sit']),
	sit(seated.drink, ['drink', 'slot', SLOT, 40, 'raise']),
	sit(seated.toast, ['toast', 'slot', SLOT, 60, 'raise']),
	sit(seated.raise, ['raise', 'slot', SLOT, 48, 'raise']),
	sit(seated.slap, ['slap', 'beat', BAR, 24, 'sit']),
	sit(seated.linked, ['linked', 'beat', BAR, 16, 'sit']),
	sit(seated.clap, ['clap', 'beat', BAR / 2, 16, 'raise']),
	bench(standing.swing, ['swing', 'beat', BAR, 16, 'stand']),
	bench(standing.sing, ['sing', 'beat', BAR, 16, 'high']),
	bench(standing.arms, ['arms', 'beat', BAR, 16, 'stand']),
	bench(standing.claps, ['claps', 'beat', BAR / 2, 16, 'high']),
	bench(standing.dance, ['dance', 'beat', BAR / 2, 16, 'stand']),
	bench(standing.toasts, ['toasts', 'slot', SLOT, 60, 'high']),
	bench(standing.draught, ['draught', 'slot', SLOT, 40, 'stand']),
	floor(standing.chat, ['chat', 'loop', 9, 24, 'work']),
	floor(standing.dance, ['jig', 'beat', BAR / 2, 16, 'work']),
	floor(standing.search, ['search', 'loop', 7.5, 24, 'work']),
	floor(standing.guard, ['guard', 'loop', 12.5, 24, 'work']),
	floor(standing.draw, ['draw', 'loop', 6, 24, 'work']),
	floor(standing.cook, ['cook', 'loop', 5, 24, 'work']),
	{ ...walk('laden'), at: standing.laden },
	{ ...walk('tray'), at: standing.tray },
	{ ...walk('stroll'), at: standing.stroll },
	...bandClips()
];
function walk(name: string): Omit<Clip, 'row'> {
	return { name, mode: 'step', round: standing.LADEN, poses: 20, stance: 'floor', far: 'work' };
}

let rows = 0;
export const CLIPS: Clip[] = SOURCES.map(({ at: _, ...clip }) => {
	const row = rows;
	// The first pose once more behind the last, so that nobody has to ask where a round ends.
	rows += clip.poses + 1;
	return { ...clip, row };
});
export const ROWS = rows;
export const clip = (name: string): number => {
	const at = CLIPS.findIndex((c) => c.name === name);
	if (at < 0) throw new Error(`nobody moves like ${name}`);
	return at;
};
/** Three texels for each of 17 bones; the last one tells what is no bone (limbs.ts). */
export const WIDTH = 17 * 3;

/** The table, a movement at a time, for whoever has to share a frame with others. */
export function* poses(): Generator<void, Float32Array> {
	const out = new Float32Array(WIDTH * ROWS * 4);
	for (const [i, { at, poses: n, mode }] of SOURCES.entries()) {
		for (let k = 0; k <= n; k++) {
			const bones = settle(at(mode === 'slot' ? k / n : (k % n) / n));
			bones.forEach((m, b) => {
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++)
						out[((CLIPS[i]!.row + k) * WIDTH + b * 3 + r) * 4 + c] = m.elements[c * 4 + r]!;
			});
			if (k % 8 === 7) yield;
		}
		yield;
	}
	return out;
}
