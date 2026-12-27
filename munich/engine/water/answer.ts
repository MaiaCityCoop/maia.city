// Puts the pieces together for whoever asks: the baked level, the river's rise after rain, waves,
// rings and the standing wave, as one height; and what lies below it.
import type { Water, WaterAt } from './surface';
import type { Sheet } from './sheet';
import { heave, type Tide } from './tide';
import type { Wakes } from './wakes';
import { type WaveHere, waveAt } from './wave';

/** Metres apart at which the surface is felt for its slope. */
const FEEL = 0.3;
/** Water thinner than this only wets the stones. */
const FILM = 0.02;

export function answers(sheet: Sheet, tide: Tide, wakes: Wakes): WaterAt {
	const wave: WaveHere = { lift: 0, foam: 0, speed: 0 };
	const own: Water = { level: 0, depth: 0, flowX: 0, flowZ: 0, up: [0, 1, 0] };

	/** Height of the surface over the sea of numbers, or NaN on land. */
	const top = (x: number, z: number, time: number): number => {
		if (!sheet.read(x, z)) return Number.NaN;
		const { here } = sheet;
		if (here.edge <= 0) return Number.NaN;
		const level = here.level + here.swing * tide.rise;
		const deep = level - here.level - here.bed;
		if (deep < FILM) return Number.NaN;
		const still = Math.min(Math.max((0.12 - here.swing) / 0.1, 0), 1);
		// Waves die where the water gets thin, and the river heaves only where it runs rough.
		const free = Math.min(deep / 0.5, 1);
		let high = still * heave(tide.lake, x, z) * free;
		if (still < 1) high += (1 - still) * here.rough * free * heave(tide.river, x, z);
		if (wakes.alive) high += wakes.height(x, z, time) * free;
		if (waveAt(x, z, time, wave)) high += wave.lift;
		return level + high;
	};

	return (x, z, time, out = own) => {
		const level = top(x, z, time);
		if (Number.isNaN(level)) return null;
		const { here } = sheet;
		const quick = 1 + 0.5 * tide.rise * here.swing;
		out.level = level;
		out.depth = Math.max(level - here.level - here.bed, FILM);
		out.flowX = here.flowX * quick;
		out.flowZ = here.flowZ * quick;
		const run = Math.hypot(out.flowX, out.flowZ);
		if (waveAt(x, z, time, wave) && run > 0.1 && wave.speed > run) {
			out.flowX *= wave.speed / run;
			out.flowZ *= wave.speed / run;
		}
		const east = top(x + FEEL, z, time);
		const south = top(x, z + FEEL, time);
		const dx = Number.isNaN(east) ? 0 : (level - east) / FEEL;
		const dz = Number.isNaN(south) ? 0 : (level - south) / FEEL;
		const long = Math.sqrt(dx * dx + 1 + dz * dz);
		out.up[0] = dx / long;
		out.up[1] = 1 / long;
		out.up[2] = dz / long;
		return out;
	};
}
