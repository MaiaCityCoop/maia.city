// The measure of what a visit leaves behind: it waits for what is let go late, and still sees what
// somebody holds.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Born } from './stream-born';

const SIZE = 40_000;
const held: Uint8Array[] = [];
let born: Born;
beforeAll(() => void (born = new Born()));
afterAll(() => born.close());

/** Made in a function of its own, so that nothing here has it in hand. */
const hold = () => void held.push(new Uint8Array(SIZE));

test('what is let go a moment later is not taken for left behind', async () => {
	hold();
	expect(await born.left()).toBe(SIZE);
	hold();
	setTimeout(() => held.pop(), 150);
	expect(await born.left()).toBe(SIZE);
});

test('what somebody holds is found however long it asks', async () => {
	hold();
	expect(await born.left()).toBe(2 * SIZE);
});
