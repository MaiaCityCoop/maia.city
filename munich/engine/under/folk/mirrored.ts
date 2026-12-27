// Tells the panes of the carriage around the eye what they mirror: its benches, and whoever really
// sits or stands in it at this hour.
import type { Fellow } from '../../move/crew/who';
import type { Look } from '../cars';
import type { DarkUniforms } from '../dark';
import { BENCHES, MIRRORED } from '../mirror.glsl';
import { zones } from '../trains/body';
import { MAKES } from '../trains/makes';

/** Eyes over the floor of somebody of average height who sits, and who stands. */
const EYES = { sits: 1.2, stands: 1.62 } as const;

const rows = new Map<Look, Float32Array<ArrayBuffer>>();
/** Where the backs of a carriage's benches stand, as trains/cabin.ts sets them up. */
export function benchesOf(look: Look): Float32Array<ArrayBuffer> {
	const known = rows.get(look);
	if (known) return known;
	const m = MAKES[look];
	const front = m.long / 2 - m.cab;
	const at = zones(m).flatMap(({ from, to, kind }) => {
		if (kind !== 'window' || to > front || to - from < 1.1) return [];
		const [middle, reach] = [(from + to) / 2, Math.min((to - from) / 2 + 0.1, 1.02)];
		return [middle - reach, middle + reach];
	});
	const out = new Float32Array(BENCHES).fill(99);
	out.set(at.slice(0, BENCHES));
	rows.set(look, out);
	return out;
}

export type Here = { fellow: Fellow; scale: number };

/** `z` is the eye's place in the carriage; the nearest are told first. */
export function mirror(u: DarkUniforms, look: Look, z: number, here: Here[]): void {
	const m = MAKES[look];
	u.uBench.value = benchesOf(look);
	u.uGlassed.value.set(...m.glass);
	const off = ({ fellow }: Here) => Math.abs(fellow.ahead - z);
	here.sort((a, b) => off(a) - off(b));
	u.uFolk.value.forEach((at, i) => {
		const one = here[i];
		if (!one) return void at.set(0, 0, 0, 0);
		const { left, aside = 0, ahead, lift, stands, person } = one.fellow;
		const eyes = (stands ? EYES.stands : EYES.sits) * one.scale;
		at.set(left + aside, m.floor + lift + eyes, ahead, (person.seed % 997) / 997);
	});
}
/** No carriage is around the eye. */
export function bare(u: DarkUniforms): void {
	if (u.uFolk.value[0]!.y) for (let i = 0; i < MIRRORED; i++) u.uFolk.value[i]!.set(0, 0, 0, 0);
}
