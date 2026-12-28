// Which people somebody sees. A machine with a mouse has the memory and the card for the measured
// ones; whoever touches the screen, and whoever opens a small city, keeps the grown ones and does
// not even fetch the others. And nobody waits for ever for people that are made beside the page.
import './folk/grown';
import { afterEach, expect, spyOn, test } from 'bun:test';
import { makeAside, PATIENCE } from '../engine/aside';
import { Folded } from '../engine/people/folded';
import { made } from '../engine/people/made';
import { givePeople, openPeople, showBody } from '../engine/people/measured';
import type { PeopleFile } from '../engine/people/measured/file';
import { bodyFor } from '../engine/people/measured/switch';

const mouse = (query: string) => ({ matches: query === '(pointer: fine)' });
const finger = (query: string) => ({ matches: query === '(pointer: coarse)' });

test('a mouse shows measured people, a finger and a tool without a page the grown ones', () => {
	expect(bodyFor('', mouse)).toBe('measured');
	expect(bodyFor('?lite=1', mouse)).toBe('measured');
	expect(bodyFor('', finger)).toBe('grown');
	expect(bodyFor('')).toBe('grown');
});

test('the small cities keep the grown ones on every machine', () => {
	for (const rung of ['pocket', 'bare']) expect(bodyFor(`?rung=${rung}`, mouse)).toBe('grown');
	expect(bodyFor('?rung=whatever', mouse)).toBe('measured');
});

test('what the address says wins over all of it', () => {
	expect(bodyFor('?people=grown', mouse)).toBe('grown');
	expect(bodyFor('?people=measured', finger)).toBe('measured');
	expect(bodyFor('?rung=pocket&people=measured', finger)).toBe('measured');
	expect(bodyFor('?people=nobody', mouse)).toBe('measured');
});

const kept = { fetch: globalThis.fetch, Worker: globalThis.Worker };
afterEach(() => {
	Object.assign(globalThis, kept);
	givePeople(null);
	showBody('grown');
});

test('only who shows the measured ones fetches their file', async () => {
	const warn = spyOn(console, 'warn').mockImplementation(() => {});
	const asked: string[] = [];
	globalThis.fetch = ((url: string) => {
		asked.push(String(url));
		return Promise.reject(new Error('no net in this test'));
	}) as unknown as typeof fetch;
	givePeople(null);
	await openPeople();
	expect(asked).toEqual([]);
	showBody('measured');
	await openPeople();
	expect(asked.map((url) => url.split('/').at(-1))).toEqual(['people.bin']);
	warn.mockRestore();
});

test('a script beside the page that hangs is given up after a minute', async () => {
	const warn = spyOn(console, 'warn').mockImplementation(() => {});
	const model = new Folded(
		1,
		Float32Array.from({ length: 24 }, (_, i) => i)
	);
	let stopped = 0;
	class Hangs {
		onmessage?: (e: { data: unknown }) => void;
		terminate() {
			stopped++;
		}
		postMessage() {
			queueMicrotask(() =>
				this.onmessage?.({ data: structuredClone(['a hat that came', model.sent]) })
			);
		}
	}
	Object.assign(globalThis, { Worker: Hangs });
	expect(PATIENCE).toBe(60_000);
	await makeAside({} as PeopleFile, 20);
	expect(stopped).toBe(1);
	expect(String(warn.mock.calls[0])).toContain('people are made on the page');
	// What came in time is used, and the page makes what is missing.
	const own = { triangles: 1, data: new Float32Array(24) };
	expect([...made('a hat that came', () => own).data]).toEqual([...model.data]);
	expect(made('a hat that did not', () => own)).toBe(own);
	warn.mockRestore();
}, 5000);

test('a script that is ready in time goes on beside the page', async () => {
	let stopped = 0;
	class Quick {
		onmessage?: (e: { data: unknown }) => void;
		terminate() {
			stopped++;
		}
		postMessage() {
			queueMicrotask(() => this.onmessage?.({ data: 'dressed' }));
		}
	}
	Object.assign(globalThis, { Worker: Quick });
	await makeAside({} as PeopleFile, 20);
	await new Promise((next) => setTimeout(next, 50));
	expect(stopped).toBe(0);
});
