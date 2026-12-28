// Parts of the city come and go while somebody moves through it. Whatever one of them keeps when it
// goes is carried along until the page closes, and the next time it comes the same is added: so each
// is built, looked at and put away three times here, on a card of paper, and has to weigh the same
// every time and leave nothing.
import { expect, test } from 'bun:test';
import type { Bytes, Named, Round } from '../film/weight/again';

const AGAIN = new URL('../film/weight/again.ts', import.meta.url).pathname;
/** Bytes by which two rounds may differ: nothing on the card. In the page the language counts its own
 * code and words among the arrays, and those grow by up to 3 MB for as long as anything runs: counted
 * one by one, the walker's arrays are the same to the byte after six rounds, and this number is not.
 * What stayed behind before this gate was there was 9 MB a round and more, or lay on the card too. */
const NOISE: Bytes = { card: 2e3, arrays: 5e6 };
/**
 * What stays on purpose, once for all: stock that is made one time and used by whoever comes. On the
 * card that is the picture for steps over the whole screen (2.3 MB), the folds of clothes (1.1) and,
 * for garden and lake, the photographs of stone and wood (2.8). In arrays the noise the clouds
 * are made of; everybody's bodies and clothes, folded up (26); where people live and walk, folded
 * too (5); the leaves of all trees with the willow among them (10); and the table of everybody's poses
 * (0.35), which held up the picture each time people came anew. A little over what was measured, so
 * that it can only get less.
 */
const STOCK: Record<Named, Bytes> = {
	sky: { card: 2.4e6, arrays: 7e6 },
	rivers: { card: 2.4e6, arrays: 11e6 },
	people: { card: 3.5e6, arrays: 27e6 },
	garden: { card: 6.3e6, arrays: 20.5e6 },
	traffic: { card: 1e4, arrays: 24e6 },
	lake: { card: 8.6e6, arrays: 43e6 },
	walker: { card: 1e4, arrays: 12e6 }
};

/** In a process of its own: a city leaves its marks on every module. */
async function rounds(name: Named): Promise<Round[]> {
	const command = ['bun', '--no-env-file', '--smol', AGAIN, name];
	const said = await new Response(Bun.spawn(command, { stderr: 'ignore' }).stdout).text();
	return JSON.parse(said.split('\n').findLast((line) => line.startsWith('[{')) ?? '[]');
}

for (const [name, stock] of Object.entries(STOCK) as [Named, Bytes][])
	test(`${name} can go and come again, and leaves nothing behind`, async () => {
		const all = await rounds(name);
		console.log(name, JSON.stringify(all));
		expect(all).toHaveLength(3);
		const [first, second, third] = all as [Round, Round, Round];
		expect(first.stands.card, `${name} is there`).toBeGreaterThan(stock.card);
		for (const kind of ['card', 'arrays'] as const) {
			// The first time also makes the stock; from then on every round is like the one before.
			for (const when of ['stands', 'gone'] as const) {
				const more = third[when][kind] - second[when][kind];
				expect(more, `more when ${when}, ${kind}`).toBeLessThan(NOISE[kind]);
				if (kind === 'card') expect(-more, `less when ${when}`).toBeLessThan(NOISE.card);
			}
			for (const { gone } of all)
				expect(gone[kind], `left behind, ${kind}`).toBeLessThan(stock[kind]);
		}
	}, 600_000);
