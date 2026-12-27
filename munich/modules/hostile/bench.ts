// Puts a module behind the real door for a gate: the same worker, the same watchdog, and a city
// beside it that counts how late its pictures are.
import { readFileSync } from 'node:fs';
import { type Manifest, PLAYER, START } from '../door/contract';
import { Link, type Line } from '../door/link';
import { wake } from '../door/player';
import type { Open } from '../door/player';
import { printOf } from '../door/reader';
import type { Runner } from '../door/runner';
import { fileOf } from '../keep';

const ROOT = new URL('../../', import.meta.url).pathname;
export const quickjs = new Uint8Array(
	readFileSync(Bun.resolveSync('@jitl/quickjs-wasmfile-release-sync/wasm', ROOT))
);
let built: Promise<string> | undefined;
/** The worker as the page gets it. */
export const workerText = () =>
	(built ??= Bun.build({
		entrypoints: [`${ROOT}modules/door/worker.ts`],
		target: 'browser',
		minify: true
	}).then((b) => b.outputs[0]!.text()));

export const SIZE = [8, 4, 8] as const;
const CELLS = 4;
/** A flat place of eight by eight metres. */
export function ground(seed = 7, steps = 60, size: readonly number[] = SIZE): Float64Array {
	const m = new Float64Array(START + CELLS * CELLS * 2);
	m.set([1, seed, steps, ...size, CELLS, CELLS]);
	return m;
}
/** One player at (x, z), who may press the key. */
export function step(n: number, key = false, x = 0, z = 1, plays = true): Float64Array {
	const m = new Float64Array(2 + PLAYER);
	m.set([n, 1, 0, plays ? 1 : 0, x, 0, z, 0, 0, 0, 0, 0, key ? 1 : 0, 1.7]);
	return m;
}

export type File = string | Uint8Array<ArrayBuffer>;
export async function wordFor(file: File, more: Partial<Open> = {}): Promise<Open> {
	const script = typeof file === 'string';
	const bytes = script ? (new TextEncoder().encode(file) as Uint8Array<ArrayBuffer>) : file;
	return {
		...{ kind: 'play', runs: script ? 'script' : 'wasm', bytes, print: await printOf(bytes) },
		...{ size: SIZE, steps: 60, start: ground(), quickjs: script ? quickjs : undefined },
		...more
	} as Open;
}
/** Without a worker, for what only the numbers show. */
export const direct = async (file: File): Promise<Runner> => wake(await wordFor(file));

/** What a game's builder has kept; one that is a .wasm by itself has no script. */
export const game = (name: string) => {
	const home = `${ROOT}games/${name}/`;
	const file = home + fileOf(name);
	const script = file.endsWith('.wasm') ? '' : readFileSync(file, 'utf8');
	const manifest = JSON.parse(readFileSync(`${home}manifest.json`, 'utf8')) as Manifest;
	return { script, manifest };
};

const PICTURE = 1000 / 60;
/** Milliseconds this thread has stood in the queue for a core, as Linux counts them: what other
 * programs on the machine take is not what a module costs. */
function queued(): number {
	try {
		return Number(readFileSync('/proc/thread-self/schedstat', 'utf8').split(' ')[1]) / 1e6;
	} catch {
		return 0;
	}
}
const spent = () => performance.now() - queued();
export type Seen = {
	link: Link;
	/** Pictures drawn, the longest the city worked for one, and how many pictures it took to end. */
	pictures: number;
	cost: number;
	workers: number;
	answers: number;
};
let working = 0;

/** Milliseconds the city may spend on a module in one picture. */
export const TIME = 8;

/** Plays a module in its worker for so many seconds of play, or until it is over. A hitch that is
 * the module's doing comes again; one that a crowded machine or this runtime's own cleaning made
 * does not, so a slow picture gets two more tries. */
export async function play(file: File, seconds = 3, more: Partial<Open> = {}): Promise<Seen> {
	let seen = await once(file, seconds, more);
	for (let tries = 0; tries < 2 && seen.cost >= TIME; tries++) {
		const again = await once(file, seconds, more);
		if (again.cost < seen.cost) seen = again;
	}
	return seen;
}

async function once(file: File, seconds: number, more: Partial<Open>): Promise<Seen> {
	const url = URL.createObjectURL(new Blob([await workerText()], { type: 'text/javascript' }));
	const worker = new Worker(url, { type: 'module' }) as unknown as Line & Worker;
	working++;
	const end = worker.terminate.bind(worker);
	// What the city does when an answer comes counts as well.
	let heard = 0;
	worker.terminate = () => {
		working--;
		end();
	};
	const link = new Link(worker, more.steps ?? 60);
	const hear = worker.onmessage!;
	worker.onmessage = (e) => {
		const began = spent();
		hear(e);
		heard += spent() - began;
	};
	link.open(await wordFor(file, more));
	let [pictures, cost, answers, opened] = [0, 0, 0, 0];
	const most = 60 * 30;
	while (link.state !== 'over' && pictures++ < most && opened < seconds * 60) {
		if (link.state === 'runs') opened++;
		const began = spent();
		link.frame(PICTURE / 1000, (n) => step(n, n % 50 === 10));
		answers += link.answers.length;
		link.answers.length = 0;
		cost = Math.max(cost, spent() - began + heard);
		heard = 0;
		await Bun.sleep(PICTURE);
	}
	if (link.state !== 'over') link.end('the gate has seen enough');
	URL.revokeObjectURL(url);
	return { link, pictures, cost, workers: working, answers };
}
