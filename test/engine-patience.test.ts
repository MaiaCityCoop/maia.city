// A program has its time from its turn on, not from when it was asked: many wait for one worker.
import { expect, test } from 'bun:test';
import { Patience } from '../src/lib/engine/patience';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('programs that wait for their turn are not late, however long all of them take', async () => {
	let late = 0;
	const patience = new Patience(120, () => late++);
	for (let i = 0; i < 4; i++) patience.asked();
	for (let i = 0; i < 4; i++) {
		await wait(60);
		patience.answered();
	}
	await wait(180);
	expect(late).toBe(0);
});

test('one that does not answer in its own time is late, once', async () => {
	let late = 0;
	const patience = new Patience(40, () => late++);
	patience.asked();
	patience.asked();
	await wait(150);
	expect(late).toBe(1);
});

test('nobody is late once the worker is ended, and the next one has its whole time', async () => {
	let late = 0;
	const patience = new Patience(40, () => late++);
	patience.asked();
	patience.end();
	await wait(90);
	expect(late).toBe(0);
	patience.asked();
	await wait(90);
	expect(late).toBe(1);
});
