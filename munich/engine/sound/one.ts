// One sound from one row of numbers: what the slot `sound.source` promises to anybody who sends a
// row of their own. The city's own sounds have generators of their own (voices/); this one makes
// whatever a share of noise, a pitch, a width and an uneven beat can describe.
import type { Sound } from '../../plugs/slots/sounds';
import { dice, filters, sketches } from './tools';

/** Seconds that are worked out before they come round again; long enough that nobody counts. */
const LASTS = 23;

/** The sound itself, as heard one metre away: 1 is as high as a wave goes. */
export function waveOf(row: Sound, seed: number, rate: number, seconds = LASTS): Float32Array {
	const a = { rate, ...dice() };
	const b = { ...a, ...filters(a) };
	const { filter, fill, chance, white, wander, clear, ping, puff, ink, due } = {
		...b,
		...sketches(b)
	};
	const n = Math.round(seconds * rate);
	const out = new Float32Array(n);
	const half = 2 ** (row.wide / 2);
	const [low, high] = [row.pitch / half, Math.min(row.pitch * half, rate * 0.45)];
	if (row.beat < 0.05) {
		const band = filter(row.pitch, Math.max(1 / (half - 1 / half), 0.3));
		const g = 0.25 * fill(low, high);
		for (let i = -4000, turn = 0; i < n; i++) {
			const t = i / rate;
			const swell = 1 + 0.6 * row.uneven * wander(t * 1.3, seed);
			turn += (row.pitch * (1 + 0.012 * row.wide * wander(t * 5, seed + 1))) / rate;
			const noise = band.run(white(i, seed)).band * g;
			const tone = 0.2 * (Math.sin(6.2832 * turn) + 0.4 * Math.sin(12.5664 * turn));
			if (i >= 0) out[i] = swell * (row.noise * noise + (1 - row.noise) * tone);
		}
		return out;
	}
	const fade = Math.min(0.35 / row.beat, 0.25) * (0.35 + 0.65 * (1 - row.noise));
	// The tail of the last blow falls on the beginning, so that the seam is not heard.
	const pen = {
		put: (at: number, wave: Float32Array, long: number, gain: number) => {
			for (let i = 0; i < long; i++) out[(((at + i) % n) + n) % n]! += wave[i]! * gain;
		}
	};
	due(0, n, 1 / row.beat, row.uneven * 1.6, seed, (i, moment) => {
		clear();
		const pitch = row.pitch * 2 ** (row.wide * 0.35 * (chance(i, seed + 2) - 0.5));
		if (row.noise < 1)
			for (const [part, h] of [
				[1, 0.5],
				[1.52, 0.3],
				[2.71, 0.2]
			] as const)
				ping(pitch * part, fade / part, h * (1 - row.noise));
		if (row.noise > 0) puff([low, high], 0.001, fade * 0.6, 0.35 * row.noise, i + seed);
		ink(pen, moment, 1 - 0.6 * row.uneven * chance(i, seed + 3));
	});
	return out;
}

/**
 * The promise of the slot: an AudioNode that is heard at once and goes on. `reach` metres away it is
 * half as loud, which the panner of whoever places it needs to know.
 */
export function soundOf(row: Sound, seed: number, context: BaseAudioContext): AudioNode {
	const wave = waveOf(row, seed, context.sampleRate);
	const buffer = context.createBuffer(1, wave.length, context.sampleRate);
	buffer.copyToChannel(wave as Float32Array<ArrayBuffer>, 0);
	const source = context.createBufferSource();
	source.buffer = buffer;
	source.loop = true;
	const place = context.createPanner();
	place.panningModel = 'equalpower';
	place.distanceModel = 'inverse';
	place.refDistance = row.near;
	source.connect(place);
	source.start();
	return place;
}

/** Rows for the slot's own shelf: the simplest true picture of some of the city's sounds. */
export const OWN: Record<string, Sound> = {
	rain: { noise: 1, pitch: 3200, wide: 3.2, beat: 0, uneven: 0.4, near: 6 },
	drip: { noise: 0.1, pitch: 1450, wide: 0.5, beat: 0.8, uneven: 0.3, near: 1.5 },
	step: { noise: 0.55, pitch: 900, wide: 3, beat: 1.9, uneven: 0.12, near: 2 },
	setts: { noise: 0.6, pitch: 520, wide: 3.4, beat: 24, uneven: 0.8, near: 5 },
	leaves: { noise: 1, pitch: 4200, wide: 2, beat: 0, uneven: 1, near: 8 },
	weir: { noise: 1, pitch: 700, wide: 5, beat: 0, uneven: 0.3, near: 20 },
	knock: { noise: 0.15, pitch: 180, wide: 0.6, beat: 0.4, uneven: 1, near: 4 }
};
