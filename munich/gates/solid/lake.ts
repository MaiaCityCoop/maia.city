// The Kleinhesseloher See by the clock of the city: boats against the bank, the piers, the boats at
// rest and each other, and birds against what stands on the shore and against each other.
import { KINDS } from '../../engine/lake/life/birds/list';
import { LONG as BIRDS } from '../../engine/lake/life/check';
import { known } from '../../engine/lake/life/ways/known';
import { trace } from '../../engine/lake/life/ways/flock';
import { RESIDENTS } from '../../engine/lake/life/ways/residents';
import { newHere, whereIs } from '../../engine/lake/life/ways/track';
import { BOX, groundAt, LEVEL, toBank } from '../../engine/lake/place';
import { BERTHS } from '../../engine/play/boats/lake/berths';
import { Fleet, howMany } from '../../engine/play/boats/lake/fleet';
import { newFloat, type Float } from '../../engine/play/boats/lake/float';
import { lieAt } from '../../engine/play/boats/lake/moored';
import { around } from './fixed';
import type { Fault } from './lists';
import { hits, meet, type Turned } from './shape';

/** Half a rowing boat, 4.5 m by 1.44 m, and half a pedal boat, a little shorter and wider. */
const HULL = { row: [2.25, 0.72], pedal: [1.9, 0.8] } as const;
const boxOf = (f: Float, [half, wide]: readonly [number, number]): Turned => ({
	...{ x: f.x, z: f.z, fx: Math.sin(f.yaw), fz: -Math.cos(f.yaw), half, wide },
	...{ low: LEVEL, high: LEVEL + 1 }
});

/** Two that stay in each other are one fault, with their worst moment. */
class Once {
	private readonly known = new Map<string, Fault>();
	add(key: string, fault: Fault): void {
		const was = this.known.get(key);
		if (!was || was.much < fault.much) this.known.set(key, fault);
	}
	list(): Fault[] {
		return [...this.known.values()];
	}
}

/** All boats that are out at 13 and 18 o'clock over a whole round of theirs, every second. */
export function boats(): { faults: Fault[]; out: number; seconds: number } {
	const fleet = new Fleet();
	const out = Math.min(howMany('summer', 'clear', 13), fleet.count);
	const [found, f] = [new Once(), newFloat()];
	for (let t = 0; t < fleet.period; t++) {
		const list: { id: string; box: Turned }[] = BERTHS.map((b, i) => ({
			id: `moored ${i}`,
			box: boxOf(lieAt(b, i, t, 2, f), HULL[b.kind])
		}));
		for (let i = 0; i < out; i++) {
			const box = boxOf(fleet.at(i, t, f), HULL[fleet.rounds[i]!.kind]);
			const id = `boat ${i}`;
			const at = { x: box.x, z: box.z };
			for (const s of [-1, 0, 1]) {
				const deep = toBank(box.x + box.fx * box.half * s, box.z + box.fz * box.half * s);
				if (deep > 0.05) found.add(`${id} bank`, { ...at, much: deep, what: `${id} in the bank` });
			}
			for (const b of around(box.x, box.z, box.half)) {
				const much = hits(box, b);
				const what = `${id} in ${b.body.of}: ${b.body.what}`;
				if (much > 0.05) found.add(`${id} ${b.x},${b.z}`, { ...at, much, what });
			}
			for (const o of list) {
				const much = meet(box, o.box);
				if (much > 0.05) found.add(`${id} ${o.id}`, { ...at, much, what: `${id} in ${o.id}` });
			}
			list.push({ id, box });
		}
	}
	return { faults: found.list(), out, seconds: fleet.period };
}

/** Every bird that lives there, over its whole round of eight minutes, every second. */
export function birds(): { faults: Fault[]; count: number } {
	const ground = known({ toBank, height: groundAt, level: LEVEL }, BOX);
	const all = RESIDENTS.flatMap((plan) =>
		trace(plan, ground).map((track, i) => {
			const member = plan.members[i]!;
			// Half as long as its kind, half as wide as a third of that: bodies, not wings or tails.
			// A cygnet is drawn at the size it has, half a swan (life/flocks.ts).
			const long =
				(BIRDS[KINDS[member.kind as number]?.name ?? '']?.[0] ?? member.room) * member.size;
			return { track, name: `${plan.name} ${i + 1}`, half: long * 0.3, wide: long * 0.12 };
		})
	);
	const found = new Once();
	const here = newHere();
	for (let t = 0; t < 480; t++) {
		const list: { name: string; box: Turned }[] = [];
		for (const { track, name, half, wide } of all) {
			const { x, y, z, heading } = whereIs(track, t, here);
			const [fx, fz] = [Math.sin(heading), -Math.cos(heading)];
			const box: Turned = { x, z, fx, fz, half, wide, low: y, high: y + half };
			for (const b of around(x, z, half)) {
				const much = hits(box, b);
				const what = `${name} in ${b.body.of}: ${b.body.what}`;
				if (much > 0.02) found.add(`${name} ${b.x},${b.z}`, { x, z, much, what });
			}
			for (const o of list) {
				if (Math.abs(o.box.x - x) > 2) continue;
				const much = meet(box, o.box);
				if (much > 0.02)
					found.add(`${name} ${o.name}`, { x, z, much, what: `${name} in ${o.name}` });
			}
			list.push({ name, box });
		}
	}
	return { faults: found.list(), count: all.length };
}
