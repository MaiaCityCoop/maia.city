// Compiles a program's Rust in the browser with Sabi (rustc's front end and Cranelift as WASM).
// Its small scripts come with the site; its large files (64 MB, once per browser) from our own
// storage, put where Sabi keeps its own downloads, so it finds them there and asks nobody.
import { resolve } from '$app/paths';
import abi from '../../../engine/abi/abi.rs?raw';
import { op } from '../data.svelte';
import type { Loaded } from '../../../api/shared';

const FILES = ['analyse.wasm.gz', 'emit.wasm.gz', 'link.wasm.gz', 'sysroot.bundle.gz'] as const;
const SABI = `${resolve('/')}engine/sabi/`;
/** What Sabi's worker calls its cache. */
const CACHE = 'sabi-assets-v1';

type Said = {
	type: string;
	ok?: boolean;
	message?: string;
	wasmBytes?: ArrayBuffer;
	diagnostics?: unknown;
};

async function fill(say: (line: string) => void) {
	const cache = await caches.open(CACHE);
	const at = (key: string) => new URL(SABI + key, location.href).href;
	for (const [i, file] of FILES.entries()) {
		const known = await cache.keys();
		if (known.some((r) => r.url.startsWith(at(`assets/${file}`)))) continue;
		say(`Fetching the compiler, once for this browser (${i + 1} of ${FILES.length})…`);
		const { url, key } = await op<{ url: string; key: string }>('engine.compiler', { file });
		const res = await fetch(url);
		if (!res.ok) throw new Error(`The compiler's ${file} did not arrive (${res.status})`);
		await cache.put(at(key), new Response(await res.blob()));
	}
}

/** The next message of this type; Sabi says `error` when something breaks. */
const until = (worker: Worker, type: string, send: object) =>
	new Promise<Said>((done, fail) => {
		worker.onerror = (e) => fail(new Error(e.message || 'The compiler did not start'));
		worker.onmessage = ({ data }: MessageEvent<Said>) => {
			if (data.type === 'error') fail(new Error(data.message));
			else if (data.type === type) done(data);
		};
		worker.postMessage(send);
	});

let ready: Promise<Worker> | null = null;
async function start(say: (line: string) => void) {
	await fill(say);
	say('Starting the compiler…');
	const worker = new Worker(`${SABI}worker.js`, { type: 'module' });
	await until(worker, 'ready', { type: 'init' });
	return worker;
}

/** What the compiler said, as one text whatever its shape. */
const words = (d: unknown): string =>
	typeof d === 'string'
		? d
		: Array.isArray(d)
			? d.map(words).join('\n')
			: d && typeof d === 'object'
				? words(
						(d as { rendered?: unknown }).rendered ?? (d as { message?: unknown }).message ?? ''
					)
				: '';

const base64 = (bytes: Uint8Array) => {
	let text = '';
	for (let i = 0; i < bytes.length; i += 32768)
		text += String.fromCharCode(...bytes.subarray(i, i + 32768));
	return btoa(text);
};

/** One at a time: the compiler is one worker with one answer. */
let queue: Promise<unknown> = Promise.resolve();

/** Compiles a program and keeps the result for everyone; answers its WASM and its hash. */
export function compile(doc: Loaded, say: (line: string) => void) {
	const mine = queue.then(async () => {
		ready ??= start(say).catch((e) => {
			ready = null;
			throw e;
		});
		const worker = await ready;
		say(`Compiling ${doc.title}…`);
		const rust = Object.entries(doc.files).filter(([path]) => path.endsWith('.rs'));
		const files = { ...Object.fromEntries(rust), 'src/abi.rs': abi };
		const crate = { id: 'program', name: 'program', kind: 'cdylib', edition: '2021' };
		const rest = { deps: [], cfgs: [], check_cfgs: [], env: [], codegen_metadata: '' };
		const done = await until(worker, 'compile-result', {
			type: 'compile',
			optLevel: '3',
			strip: 'symbols',
			fresh: false,
			crates: [{ ...crate, ...rest, root: 'src/lib.rs', files }]
		}).catch((e: Error): Said => ({ type: 'error', ok: false, message: e.message }));
		const log = (words(done.diagnostics) || done.message || '').slice(0, 20_000);
		const wasm = done.ok === false ? undefined : done.wasmBytes;
		const { hash } = await op<{ hash: string | null }>('engine.built', {
			source: doc.build!.source,
			log,
			...(wasm ? { base64: base64(new Uint8Array(wasm)) } : {})
		});
		if (!wasm || !hash) throw new Error(`${doc.title} does not compile:\n${log}`);
		return { wasm, hash };
	});
	queue = mine.catch(() => {}); // the next one starts whatever became of this one
	return mine;
}
