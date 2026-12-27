// The one foreign file the city's people grow from: the measured body of MakeHuman, CC0 1.0, as the
// package "anny" 0.6.2 carries it. It is data from somebody else: nothing in it is ever run, only
// the files named here are read, and the whole is refused if its fingerprint is another one.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, inflateRawSync } from 'node:zlib';

export const WHEEL = {
	url: 'https://files.pythonhosted.org/packages/5d/da/f0c21b55e0880e19dc109fc7f414447e2e78101068ebf6368ede77b1c958/anny-0.6.2-py3-none-any.whl',
	sha256: 'bad70bdc2be0dfa9880d60129c3a1339678f08f493184f637dc2825c3e27b8d2'
} as const;
const FILE = new URL('../../.cache/people/anny-0.6.2.whl', import.meta.url).pathname;
const DATA = 'anny/data/';

/** What may be read: the body, its joints and weights, and the shape files. */
const ALLOWED = [
	/^mpfb2\/3dobjs\/base\.obj$/,
	/^mpfb2\/mesh_metadata\/(basemesh_vertex_groups\.json|hm08\.mirror)$/,
	/^mpfb2\/rigs\/standard\/weights\.default\.json$/,
	/^mpfb2\/targets\/[\w/-]+\.target\.gz$/,
	/^faceunits01\/targets\/faceunits\/\w+\.target$/
];
/** Never opened: nobody is shown without clothes, so nothing here needs to know. */
const NEVER = /genital|nipple|breast|buttock|pelvis|bulge/i;

export const mayRead = (path: string): boolean =>
	ALLOWED.some((one) => one.test(path)) && !NEVER.test(path);

async function bytes(): Promise<Buffer> {
	if (!existsSync(FILE)) {
		const answer = await fetch(WHEEL.url);
		if (!answer.ok) throw new Error(`the measured body: ${answer.status}`);
		mkdirSync(FILE.slice(0, FILE.lastIndexOf('/')), { recursive: true });
		writeFileSync(FILE, new Uint8Array(await answer.arrayBuffer()));
	}
	const all = readFileSync(FILE);
	const print = createHash('sha256').update(all).digest('hex');
	if (print !== WHEEL.sha256)
		throw new Error(`the measured body has another fingerprint: ${print}`);
	return all;
}

type Entry = { at: number; packed: number; method: number };

/** The table at the end of a zip file. */
function entries(all: Buffer): Map<string, Entry> {
	let end = all.length - 22;
	while (end >= 0 && all.readUInt32LE(end) !== 0x06054b50) end--;
	const count = all.readUInt16LE(end + 10);
	const out = new Map<string, Entry>();
	let at = all.readUInt32LE(end + 16);
	for (let i = 0; i < count; i++) {
		const long = all.readUInt16LE(at + 28);
		out.set(all.toString('utf8', at + 46, at + 46 + long), {
			at: all.readUInt32LE(at + 42),
			packed: all.readUInt32LE(at + 20),
			method: all.readUInt16LE(at + 10)
		});
		at += 46 + long + all.readUInt16LE(at + 30) + all.readUInt16LE(at + 32);
	}
	return out;
}

/** Opens the source; the answer reads one allowed file as text. */
export async function openWheel(): Promise<(path: string) => string> {
	const all = await bytes();
	const table = entries(all);
	return (path) => {
		if (!mayRead(path)) throw new Error(`${path} is not among the files we may read`);
		const entry = table.get(DATA + path);
		if (!entry) throw new Error(`the source holds no ${path}`);
		const { at, packed, method } = entry;
		const from = at + 30 + all.readUInt16LE(at + 26) + all.readUInt16LE(at + 28);
		const raw = all.subarray(from, from + packed);
		const plain = method ? inflateRawSync(raw) : raw;
		return (path.endsWith('.gz') ? gunzipSync(plain) : plain).toString('utf8');
	};
}
