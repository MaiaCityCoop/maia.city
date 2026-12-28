// Three visits to a few pieces that stream and belong together: they come, weigh no more than they
// said, hold nobody up while they are built, and go without a trace.
import { expect } from 'bun:test';
import type { World } from '../film/types';
import type { Weight } from '../engine/stream/contract';
import type { Parcel } from '../engine/parcel';
import { Born } from './stream-born';
import { AWAY, calm, EVENING, NOON, type Page, type Spot, Town } from './stream-lake-town';

/** What a first visit adds for good to the page's own count of its arrays: code (stream-born.ts). */
const CODE = 12e6;
/** What the page's own count of its arrays goes to and fro by itself, between two visits. */
const DRIFTS = 2.5e6;
/** Milliseconds of work for one piece, on a machine that is slower than any phone and does other
 * things as well. A piece counts as long as the quickest of three visits. */
const PIECE = 40;

export type Visit = {
	/** The most all of them weigh together. */
	most: Weight;
	/** From where one looks, at noon and in the evening if nothing else is said. */
	looks: readonly { spot: Spot; world?: World; seconds?: number }[];
	/** What a first visit adds for good; no second one adds anything. */
	leaves?: Weight;
	/** What one does there, once all of it stands. */
	there?: (town: Town, round: number) => void | Promise<void>;
};
const MB = (bytes: number): string => (bytes / 1e6).toFixed(1);

/** The pieces that took longest, each as long as in the quickest of the visits. */
function slowest(rounds: readonly { what: string; ms: number }[][]): [string, number][] {
	const least = new Map<string, number>();
	for (const round of rounds) {
		const most = new Map<string, number>();
		for (const { what, ms } of round) most.set(what, Math.max(most.get(what) ?? 0, ms));
		for (const [what, ms] of most) least.set(what, Math.min(least.get(what) ?? Infinity, ms));
	}
	return [...least].sort((a, b) => b[1] - a[1]);
}

export async function visits(page: Page, list: readonly Parcel[], visit: Visit): Promise<void> {
	const { leaves = { card: 0.3e6, page: 1.5e6 }, most: lid } = visit;
	const names = list.map(({ name }) => name).join(', ');
	const town = new Town(page, list);
	const { programs } = page.kit.renderer.info;
	await town.looks(AWAY);
	const before = { card: page.held(), page: await calm(), state: town.state() };
	const born = new Born();
	const after: { card: number; page: number; programs: number }[] = [];
	const spent: (typeof town.spent)[] = [];
	for (let round = 0; round < 3; round++) {
		const most = { card: 0, page: 0 };
		town.spent.length = 0;
		for (const { spot, world, seconds = 1 } of visit.looks)
			for (const at of world ? [world] : [NOON!, EVENING!]) {
				await town.looks(spot, { world: at, seconds });
				most.card = Math.max(most.card, page.held() - before.card);
			}
		// Once is enough: no visit brings other lists than the first.
		if (round === 0) {
			Bun.gc(true);
			most.page = born.alive;
		}
		await visit.there?.(town, round);
		spent.push([...town.spent]);
		const also = round ? '' : `, ${MB(most.page)} MB of arrays`;
		console.log(`${names}: ${MB(most.card)} MB on the card${also}`);
		expect(most.card).toBeLessThanOrEqual(lid.card);
		expect(most.page).toBeLessThanOrEqual(lid.page);
		await town.looks(AWAY);
		expect(town.state()).toEqual(before.state);
		after.push({ card: page.held(), page: await calm(), programs: programs!.length });
	}
	const left = await born.left();
	born.close();
	const slow = slowest(spent);
	const told = slow.slice(0, 8).map(([what, ms]) => `${what} ${ms.toFixed(1)}`);
	console.log(`${names}: longest pieces in milliseconds: ${told.join(', ')}`);
	const [first, second, third] = after as [(typeof after)[0], (typeof after)[0], (typeof after)[0]];
	const drifts = after.map((it) => MB(it.page - before.page)).join(', ');
	console.log(`${names}: ${MB(left)} MB of arrays stay; the page's count is up by ${drifts}`);
	for (const it of [second, third]) {
		expect(Math.abs(it.card - first.card)).toBeLessThan(1000);
		// A shader that nobody throws away stays for good, and all that its place was made of.
		expect(it.programs).toBe(first.programs);
	}
	expect(first.card - before.card).toBeLessThan(leaves.card);
	expect(left).toBeLessThan(leaves.page);
	expect(first.page - before.page).toBeLessThan(CODE);
	expect(third.page - first.page).toBeLessThan(DRIFTS);
	expect(slow.filter(([, ms]) => ms > PIECE)).toEqual([]);
	expect(town.stream.keeper.taken).toEqual({ card: 0, page: 0 });
	town.dispose();
}
