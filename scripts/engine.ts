// Builds the engine's own part of the site into static/engine (not in git): the kernel (Rust on
// wgpu, engine/kernel). Does nothing
// when what is there was made from the same sources, so CI keeps the folder in a cache and pays
// for Rust only when the kernel changes.
//   bun run engine     test and build what is out of date
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { retry } from '../api/retry';

const KERNEL = 'engine/kernel';
const OUT = 'static/engine';
const STAMP = join(OUT, 'made-from.txt');

/** The tool that writes the kernel's JavaScript: the version Cargo.lock has, by its SHA-256. */
const BINDGEN = {
	name: 'wasm-bindgen-0.2.131-x86_64-unknown-linux-musl',
	url: 'https://github.com/wasm-bindgen/wasm-bindgen/releases/download/0.2.131',
	sha256: '98086fb6ceb07d67906c476c7d1ea86fa1a0c6b8ccf5d1023acdaf7088fec862'
};
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** One file from outside, or nothing: other bytes than the pinned ones are an error. */
async function fetched(url: string, want: string): Promise<Uint8Array> {
	const get = async () => {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`${url} answered ${res.status}`);
		return new Uint8Array(await res.arrayBuffer());
	};
	const bytes = await retry(get, { attempts: 6, baseMs: 4000, minMs: () => 1000 });
	if (sha256(bytes) !== want) throw new Error(`${url} is not the file that is pinned here`);
	return bytes;
}

function run(cmd: string[], cwd = '.') {
	const p = Bun.spawnSync(cmd, { cwd, stdout: 'inherit', stderr: 'inherit' });
	if (p.exitCode !== 0) throw new Error(`${cmd.join(' ')} failed`);
}

/** What the folder is made from: this script and every source of the kernel. */
function sources(): string {
	const files = [...new Bun.Glob('**/*').scanSync({ cwd: KERNEL })]
		.filter((f) => !f.startsWith('target/'))
		.sort();
	const all = [join('scripts', 'engine.ts'), ...files.map((f) => join(KERNEL, f))];
	return sha256(
		new TextEncoder().encode(all.map((f) => `${f} ${sha256(readFileSync(f))}`).join('\n'))
	);
}

async function kernel(dir: string) {
	const target = process.env.CARGO_TARGET_DIR ?? resolve(KERNEL, 'target');
	const wasm = join(target, 'wasm32-unknown-unknown/release/kernel.wasm');
	run(['cargo', 'build', '--release', '--locked', '--target', 'wasm32-unknown-unknown'], KERNEL);
	const packed = join(dir, 'bindgen.tgz');
	writeFileSync(packed, await fetched(`${BINDGEN.url}/${BINDGEN.name}.tar.gz`, BINDGEN.sha256));
	run(['tar', '-xzf', packed, '-C', dir]);
	run([
		join(dir, BINDGEN.name, 'wasm-bindgen'),
		'--target',
		'web',
		'--no-typescript',
		'--remove-name-section',
		'--out-dir',
		OUT,
		wasm
	]);
}

async function build() {
	const made = sources();
	if (existsSync(STAMP) && readFileSync(STAMP, 'utf8') === made)
		return console.log('engine: up to date');
	run(['cargo', 'fmt', '--check'], KERNEL);
	run(['cargo', 'test', '--locked'], KERNEL);
	rmSync(OUT, { recursive: true, force: true });
	const dir = mkdtempSync(join(tmpdir(), 'maia-engine-'));
	try {
		await kernel(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	writeFileSync(STAMP, made);
	console.log(`engine: built ${OUT}`);
}

await build();
