// Everybody's body at the wave, grown one after the other. Pure numbers, so that a small city can
// grow them beside its page (eisbach/grower.ts).
import { CUTS } from '../body/board';
import type { Grown } from '../body/grow';
import { growBoard, growSeat, STILL } from '../body/seat';
import { newBones, solve } from '../body/skeleton';
import { grow, type Who } from '../body/wear';
import type { Model } from '../look/store';
import { RIDERS, riding, standing, SURFERS } from './cast';
import { growDog } from './dog';
import { watching, WATCHERS_BY } from './watchers';

/** A row of the store: how its body is grown, or the row whose body it wears in other colours. */
type Row = { grows: () => Model; like?: number };
const person = (who: () => Who): Row => ({
	grows: () => {
		const it = who();
		return { grown: grow(it), bind: solve(it.pose, newBones()) };
	}
});
const thing = (grown: () => Grown): Row => ({
	grows: () => ({ grown: grown(), bind: solve(STILL, newBones()) })
});

/** Surfers, riders, watchers, the beam to sit on, the dog and the board one may take. */
function castRows(): Row[] {
	const out: Row[] = [];
	// Two surfers of the same build, hair, pose and board share one body; colours tell them apart.
	const alike = new Map<string, number>();
	for (const [i, s] of SURFERS.entries()) {
		const key = [s.pose, s.hair, s.cut, !!s.woman].join();
		out.push({ ...person(() => standing(s, i + 1)), like: alike.get(key) });
		if (!alike.has(key)) alike.set(key, i);
	}
	for (const [i, hair] of RIDERS.entries()) out.push(person(() => riding(hair, i + 40)));
	const first = out.length;
	for (const [i, w] of WATCHERS_BY.entries())
		out.push({
			...person(() => watching(w, i + 60)),
			like: w.like === undefined ? undefined : first + w.like
		});
	return [...out, thing(growSeat), thing(growDog), thing(() => growBoard(CUTS.short))];
}
let known: Row[] | undefined;
const rows = () => (known ??= castRows());

/** The body of one row alone. */
export function bodyOf(row: number): Model {
	const { grows, like } = rows()[row]!;
	return like === undefined ? grows() : bodyOf(like);
}

/** Grows everybody a body at a time, so that whoever is already walking about does not freeze. */
export function* bodies(): Generator<void, Model[]> {
	const models: Model[] = [];
	for (const { grows, like } of rows()) {
		models.push(like === undefined ? grows() : models[like]!);
		yield;
	}
	return models;
}
