// Renders what the city sounds like into a file, without a browser: for films, and for ears.
//
//   bun munich/film/sound.ts <out.wav> <what> <seconds> [from]
//
// `what` is one of the scenes in engine/sound/scenes; without it, their names are printed. Or a
// shot of the series with its real traffic, people and camera: shot:<id> or shot:<episode>/<number>.
// Or a whole episode, cut where the picture is cut: episode:<number>.
//
// Shots and episodes come out at one loudness, -16 LUFS and no peak over -1 dBFS, with one gain for
// the whole file. So render an episode as a whole: its shots one by one would each get their own.
import { bentOf, type Level, levelled, lufsOf, peakOf } from '../engine/sound/level';
import { loudnessOf } from '../engine/sound/measure';
import { render, type Score, type Taken } from '../engine/sound/render';
import { SCENES } from '../engine/sound/scenes';

const RATE = 48000;

/** Two channels of 16 bits, with a grain of noise so that quiet tails do not crackle. */
export function wavOf({ left, right }: Taken, rate = RATE): Uint8Array {
	const n = left.length;
	const file = new DataView(new ArrayBuffer(44 + n * 4));
	const text = (at: number, word: string) =>
		[...word].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
	text(0, 'RIFF');
	file.setUint32(4, 36 + n * 4, true);
	text(8, 'WAVEfmt ');
	file.setUint32(16, 16, true);
	file.setUint16(20, 1, true);
	file.setUint16(22, 2, true);
	file.setUint32(24, rate, true);
	file.setUint32(28, rate * 4, true);
	file.setUint16(32, 4, true);
	file.setUint16(34, 16, true);
	text(36, 'data');
	file.setUint32(40, n * 4, true);
	let dice = 1;
	const grain = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
	const put = (at: number, x: number) => {
		const v = Math.round(x * 32767 + grain() - grain());
		file.setInt16(at, Math.max(-32768, Math.min(32767, v)), true);
	};
	for (let i = 0; i < n; i++) {
		put(44 + i * 4, left[i]!);
		put(46 + i * 4, right[i]!);
	}
	return new Uint8Array(file.buffer);
}

/** The whole city is only read when a shot asks for it. */
async function scoreOf(name: string): Promise<Score | undefined> {
	const { findShot, scoreOfShot } = await import('../engine/sound/scenes/shot');
	const found = findShot(name);
	return found ? scoreOfShot(found.shot, found.starts) : undefined;
}

async function takeOf(
	what: string,
	from: number,
	seconds: number
): Promise<(Taken & Partial<Level>) | undefined> {
	if (what.startsWith('episode:')) {
		const { takeOfShots } = await import('../engine/sound/scenes/shot');
		const { SERIES } = await import('./series');
		const episode = SERIES[Number(what.slice(8)) - 1];
		return episode && levelled(takeOfShots(episode.shots, RATE), RATE);
	}
	const film = what.startsWith('shot:');
	const score = film ? await scoreOf(what.slice(5)) : SCENES[what];
	if (!score) return;
	const taken = render(score, { from, seconds: seconds || score.lasts, rate: RATE, bent: !film });
	return film ? levelled(taken, RATE) : taken;
}

if (import.meta.main) {
	const [out, what = '', seconds, from = '0'] = process.argv.slice(2);
	const start = performance.now();
	const taken = out ? await takeOf(what, Number(from), Number(seconds) || 0) : undefined;
	if (!out || !taken) {
		for (const [name, { about, lasts }] of Object.entries(SCENES))
			console.log(`${name.padEnd(22)} ${String(lasts).padStart(3)} s  ${about}`);
		process.exit(out ? 1 : 0);
	}
	await Bun.write(out, wavOf(taken));
	const ears = [taken.left, taken.right];
	const { lufs = lufsOf(ears, RATE), peak = peakOf(ears), bent = bentOf(ears), gain } = taken;
	const lifted = gain === undefined ? '' : `, brought there by ${gain.toFixed(1)} dB`;
	const worked = ((performance.now() - start) / 1000).toFixed(1);
	console.log(
		`${out}: ${loudnessOf(taken.near, RATE).toFixed(1)} dB(A) there; ${lufs.toFixed(1)} LUFS and ` +
			`${peak.toFixed(1)} dBFS at its peak in the file${lifted}; ${(100 * bent).toFixed(2)} % of it ` +
			`bent; ${worked} s`
	);
}
