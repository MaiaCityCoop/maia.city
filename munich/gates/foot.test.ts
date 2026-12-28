// What the page holds beside the card while somebody walks in the city: arrays, and the objects of
// the language itself. Nobody counted these, and there were 185 MB of them, more than of anything
// else in the page: pairs of numbers for corners nobody asks about any more. A phone counts them too.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { OnFoot } from '../film/weight/foot';

setDefaultTimeout(600_000);
const FOOT = new URL('../film/weight/foot.ts', import.meta.url).pathname;
/** Bytes of all objects after a full cleaning up, and how many there are. A little over what is
 * reached, so that it can only get less. */
const OBJECTS = 125e6;
const MANY = 1.6e6;
/** Bytes in arrays, at Marienplatz and at sharpness 1. */
const ARRAYS = 250e6;
/** The walker is made in pieces while the picture goes on. How long one takes depends on the machine,
 * and which part of the whole it is does not: the longest is a sixteenth of 2.3 seconds. */
const PIECE = 0.15;

let found: OnFoot;
beforeAll(async () => {
	// In a process of its own, so that nothing of other gates is counted.
	const command = ['bun', '--no-env-file', '--smol', FOOT, 'json'];
	const said = await new Response(Bun.spawn(command, { stderr: 'ignore' }).stdout).text();
	found = JSON.parse(said.split('\n').findLast((line) => line.startsWith('{"stands"')) ?? '{}');
	console.log(JSON.stringify(found));
});

test('somebody walks, and the page keeps few objects and arrays', () => {
	const { objects, many, arrays } = found.walks;
	expect(objects).toBeLessThan(OBJECTS);
	expect(many).toBeLessThan(MANY);
	expect(arrays).toBeLessThan(ARRAYS);
});

test('the walker comes in pieces, so that the picture can go on in between', () => {
	const whole = found.pieces.reduce((a, b) => a + b, 0);
	expect(found.pieces.length).toBeGreaterThan(60);
	expect(Math.max(...found.pieces) / whole).toBeLessThan(PIECE);
});

test('the people of the street go to the card once, and not again for whoever rides a tram', () => {
	expect(found.sent).toBe(0);
});
