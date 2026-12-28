// A page that nobody has to load anew lives for hours: through a release that takes its files away,
// through a net that comes and goes, and behind other apps.
import { expect, test } from 'bun:test';
import { inLine, patiently, script } from '../engine/stream/early/line';
import { hire } from '../engine/stream/helper';
import { isLost } from '../engine/stream/lost';
import { pageScripts } from '../page/build';
import { painted } from '../ui/dom';
import { Tips } from '../ui/move/tips';
import { Fresh } from '../ui/stay/fresh';

const breath = (ms = 0) => new Promise((done) => setTimeout(done, ms));

test('a page of yesterday asks once for a fresh one, when nobody moves or somebody comes back', () => {
	let asked = 0;
	const fresh = new Fresh(() => ++asked > 0);
	// As long as all files are there nobody is asked for anything.
	for (let i = 0; i < 200; i++) fresh.look(false, i);
	fresh.returns();
	fresh.look(false, 0);
	expect(asked).toBe(0);
	// Whoever walks on, or steers a boat, is left alone.
	for (let i = 0; i < 200; i++) fresh.look(true, i % 9);
	expect(asked).toBe(0);
	fresh.look(true, 60);
	expect(asked).toBe(1);
	// It may be refused, for a page that opens itself twice in a quarter of an hour goes in circles.
	for (let i = 0; i < 200; i++) fresh.look(true, i);
	expect(asked).toBe(1);
	const other = new Fresh(() => ++asked > 0);
	other.returns();
	other.look(true, 0);
	expect(asked).toBe(2);
});

test('the line on the empty page is painted before the hard work begins, seen or not', async () => {
	const real = globalThis.requestAnimationFrame;
	const log: string[] = [];
	const frame = (draw: () => void) => {
		setTimeout(() => (draw(), log.push('painted')), 5);
		return 1;
	};
	Object.assign(globalThis, { requestAnimationFrame: frame });
	await painted();
	log.push('works');
	expect(log).toEqual(['painted', 'works']);
	// A tab behind another one gets no frames, and opens all the same.
	Object.assign(globalThis, { requestAnimationFrame: () => 1 });
	await painted();
	Object.assign(globalThis, { requestAnimationFrame: real });
});

test('the map comes one file after the other, and a net that drops only makes it later', async () => {
	const log: string[] = [];
	let [open, most, drops] = [0, 0, 3];
	const by = inLine(
		(async (url: string) => {
			most = Math.max(most, ++open);
			await breath(2);
			open--;
			if (url === 'b' && drops-- > 0) throw new TypeError('Failed to fetch');
			if (url === 'c') throw new Error('assets/c.bin answered 404');
			log.push(url);
			return { meta: url, arrays: {} };
		}) as never,
		async () => void log.push('waits')
	);
	const [a, b, c, d] = [by('a'), by('b'), by('c'), by('d')];
	expect((await a).meta).toBe('a' as never);
	expect((await b).meta).toBe('b' as never);
	// What no host has any more is no question of patience.
	expect(await c.catch((why: Error) => why.message)).toContain('404');
	expect((await d).meta).toBe('d' as never);
	expect(most).toBe(1);
	expect(log).toEqual(['a', 'waits', 'waits', 'waits', 'b', 'd']);
});

test('whoever waits for a net that is away is told so, once, and not before it has failed', async () => {
	let told = 0;
	const [works, drops] = [async () => 'here', [1, 2, 3]];
	await patiently(works, undefined, () => told++);
	expect(told).toBe(0);
	const late = async () => {
		if (drops.pop()) throw new TypeError('Failed to fetch');
		return 'late';
	};
	const wait = async () => {};
	expect(await patiently(late, wait, () => told++)).toBe('late');
	expect(told).toBe(1);
});

test('a script that stays away while the net is there is gone, and the page is an old one', async () => {
	const waits: number[] = [];
	const wait = async (ms: number) => void waits.push(ms);
	const drops = (times: number) => () =>
		times-- > 0 ? Promise.reject(new TypeError('Importing a module script failed.')) : 'here';
	// No browser says why a script did not come, so one tries for a minute.
	expect(await script(async () => drops(0)(), wait)).toBe('here');
	const late = drops(3);
	expect(await script(async () => late(), wait)).toBe('here');
	expect(waits).toEqual([2000, 4000, 8000]);
	const gone = drops(Infinity);
	const why = await script(async () => gone(), wait).catch((error) => error);
	expect(isLost(why)).toBe(true);
	expect(waits.length).toBeLessThan(10);
	// Without a net it is nobody's fault, and one goes on waiting.
	let [on, asked] = [false, 0];
	const back = script(
		async () => {
			if (++asked < 40) throw new TypeError('Importing a module script failed.');
			on = true;
			return 'back';
		},
		wait,
		() => on
	);
	expect(await back).toBe('back');
});

test('nobody is sent to look for a ride while nothing drives yet', () => {
	const real = globalThis.document;
	const node = () => ({ append() {}, setAttribute() {}, classList: { toggle() {} } });
	Object.assign(globalThis, { document: { createElement: node } });
	const tips = new Tips();
	const at = { x: 0, z: 0 };
	const walker = { m: { way: 'foot', view: { zoom: 0 }, cam: at }, say: { does: '' } };
	const walks = (steps: number) => {
		for (let k = 0; k < steps; k++, at.x += 0.5) tips.show(walker as never, 1 / 30, true);
		return tips.line.textContent;
	};
	expect(walks(1)).toContain('Left thumb walks');
	expect(walks(200)).toContain('Left thumb walks');
	tips.rides = true;
	expect(walks(1)).toContain('Walk up to anything that moves');
	globalThis.document = real;
});

test('what the worker builds is no part of the script a page opens with, nor of the city behind it', async () => {
	const { all, first, city } = await pageScripts();
	const builders = Object.keys(all).filter((name) => name.startsWith('munich-builders-'));
	expect(builders).toHaveLength(1);
	expect([...first, ...city]).not.toContain(builders[0]!);
	// Areas are clipped where the map is baked. The library for that weighs 45 kB, packed.
	expect(Object.values(all).some((text) => text.includes('ClipperOffset'))).toBe(false);
}, 60_000);

test('where no worker starts the page fetches the builders and does the work itself', async () => {
	let tries = 0;
	const { ask } = hire<{ adder: { add(a: number, b: number): number } }>(undefined, async () => {
		if (++tries === 1) throw new Error('no net');
		return { adder: { add: (a, b) => a + b } };
	});
	// What a net that drops has broken is asked for again; what has come is asked for once.
	await expect(ask.adder.add(1, 2)).rejects.toThrow('no net');
	expect(await Promise.all([ask.adder.add(1, 2), ask.adder.add(3, 4)])).toEqual([3, 7]);
	expect(tries).toBe(2);
});
