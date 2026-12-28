// Three visits to one place that streams: it comes, weighs no more than it said at any hour and in
// any season, holds nobody up while it is built, and goes without a trace.
import { expect } from 'bun:test';
import type { World } from '../film/types';
import { type PieceName, PIECES, SITES, type SiteName } from '../engine/stream/budget';
import { plus, type Weight } from '../engine/stream/contract';
import { Born } from './stream-born';
import { arrays, AWAY, calm, listed, type Page, type Spot, spotOf, Town } from './stream-town';

/** What a first visit adds for good to the page's own count of its arrays: code (stream-born.ts). */
const CODE = 12e6;
/** What that count goes to and fro by itself, between two visits. */
export const DRIFTS = 2.5e6;
/** The same between the beginnings of two pieces, a second or so apart. */
const SHAKES = 1e6;
/** Milliseconds of work for one piece of a place, on a machine that is slower than any phone and does
 * other things as well. A piece counts as long as the quickest of three visits. */
const PIECE = 40;

export type Visit = {
	/** From where one looks, in which hour and season; the heaviest of them all counts. */
	looks: readonly { spot?: Spot; world: World; seconds?: number; above?: number }[];
	/** What a first visit adds for good in arrays and on the card; no second one adds anything. */
	leaves?: Weight;
	/** The code of a first visit, where a place has more of it than others. */
	code?: number;
	/** What else belongs to the same place and comes along: all its pieces, if nothing is said. */
	with?: readonly PieceName[];
	/** What one does there, once all of it stands. */
	there?: (town: Town, round: number) => void | Promise<void>;
};

const MB = (bytes: number): string => (bytes / 1e6).toFixed(1);

/** The pieces that took longest, each as long as in the quickest of the visits. */
export function slowest(rounds: readonly { what: string; ms: number }[][]): [string, number][] {
	const least = new Map<string, number>();
	for (const round of rounds) {
		const most = new Map<string, number>();
		for (const { what, ms } of round) most.set(what, Math.max(most.get(what) ?? 0, ms));
		for (const [what, ms] of most) least.set(what, Math.min(least.get(what) ?? Infinity, ms));
	}
	return [...least].sort((a, b) => b[1] - a[1]);
}

const weightOf = (what: string): Weight =>
	what in PIECES ? PIECES[what as PieceName] : SITES[what as SiteName];

export async function visits(page: Page, name: SiteName, visit: Visit): Promise<void> {
	const { leaves = { card: 0.3e6, page: 0.8e6 }, code = CODE } = visit;
	const own = listed(name);
	const come = visit.with ?? (own.pieces ?? []).map((it) => it.name);
	const town = new Town(page, [own], { card: 200e6, page: 100e6 });
	const { stream, scene, space, passes, stood } = town;
	const { programs } = page.kit.renderer.info;
	await town.looks(AWAY);
	const state = () => [scene.children.length, space.rooms.length, passes.size, stood.size];
	const before = { card: page.held(), page: await calm(), state: state() };
	const born = new Born();
	const after: { card: number; page: number; programs: number }[] = [];
	const spent: (typeof town.spent)[] = [];
	const lid = [name, ...come].map(weightOf).reduce((sum, it) => plus(sum, it));
	for (let round = 0; round < 3; round++) {
		// The first visit also brings what stays, and from then on that is no longer counted.
		const free = round ? { card: 0, page: 0 } : { card: leaves.card, page: code };
		const since = { card: before.card, page: after[0]?.page ?? before.page };
		const most = { card: 0, page: 0 };
		town.spent.length = 0;
		for (const { spot = spotOf(own), world, seconds = 2, above } of visit.looks) {
			await town.looks(spot, { world, seconds, above });
			most.card = Math.max(most.card, page.held() - since.card);
			most.page = Math.max(most.page, arrays() - since.page);
		}
		for (const it of [name, ...come]) expect([it, stood.has(it)]).toEqual([it, true]);
		await visit.there?.(town, round);
		spent.push([...town.spent]);
		const all = town.weights();
		for (const [what, { card, page }] of all)
			console.log(`  ${what}: ${MB(card)} MB on the card, ${MB(page)} MB of arrays`);
		console.log(`${name}: ${MB(most.card)} MB on the card, ${MB(most.page)} MB of arrays`);
		for (const [what, { card, page }] of all) {
			const { card: most, page: arrays } = weightOf(what);
			expect([what, card <= most + free.card]).toEqual([what, true]);
			expect([what, page <= arrays + free.page + SHAKES]).toEqual([what, true]);
		}
		expect(most.card).toBeLessThanOrEqual(lid.card + free.card);
		expect(most.page).toBeLessThanOrEqual(lid.page + free.page);
		await town.looks(AWAY);
		expect(state()).toEqual(before.state);
		after.push({ card: page.held(), page: await calm(), programs: programs!.length });
	}
	const left = await born.left();
	born.close();
	const [first, second, third] = after as [(typeof after)[0], (typeof after)[0], (typeof after)[0]];
	const drifts = after.map((it) => MB(it.page - before.page)).join(', ');
	console.log(`${name}: ${MB(left)} MB of its arrays stay; the page's count is up by ${drifts}`);
	quick(name, spent);
	for (const it of [second, third]) {
		expect(Math.abs(it.card - first.card)).toBeLessThan(1000);
		// A shader that nobody throws away stays for good, and all that its place was made of.
		expect(it.programs).toBe(first.programs);
	}
	expect(first.card - before.card).toBeLessThan(leaves.card);
	expect(left).toBeLessThan(leaves.page);
	expect(first.page - before.page).toBeLessThan(code);
	expect(third.page - first.page).toBeLessThan(DRIFTS);
	expect(stream.keeper.taken).toEqual({ card: 0, page: 0 });
	stream.dispose();
}

/** Nothing it is built of held a picture up. */
function quick(name: string, rounds: Parameters<typeof slowest>[0]): void {
	const slow = slowest(rounds);
	const told = slow.slice(0, 4).map(([what, ms]) => `${what} ${ms.toFixed(1)}`);
	console.log(`${name}: longest pieces in milliseconds: ${told.join(', ')}`);
	expect(slow.filter(([, ms]) => ms > PIECE)).toEqual([]);
}
