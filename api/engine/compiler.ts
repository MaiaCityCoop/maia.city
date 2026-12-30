// The one compiler of the engine's programs: Sabi, rustc's front end and Cranelift as pure WASM,
// run by our own server (sabi.ts), which alone may say what a program compiled to. One pinned
// release, kept in our own storage.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import abi from '../../engine/abi/abi.rs' with { type: 'text' };

const RELEASE = 'nightly-2026-12-20';
const FILES = `https://github.com/iamacoffeepot/sabi/releases/download/${RELEASE}`;
const SCRIPTS = `https://raw.githubusercontent.com/iamacoffeepot/sabi/${RELEASE}/web`;

/** engine/abi/abi.rs is compiled into every program: another door, another build. */
const ABI = bytesToHex(blake3(utf8ToBytes(abi)));
export const COMPILER = `sabi-${RELEASE}-${ABI.slice(0, 12)}`;

/** The compiler's files with their SHA-256, as the release publishes them. */
export const ASSETS = [
	{
		url: `${SCRIPTS}/worker.js`,
		sha256: '46218fd27daab64d9c08859a7169b40c63471aae452f11629740cc596cc04386'
	},
	{
		url: `${SCRIPTS}/wasi.js`,
		sha256: 'ce410a98955cdbf58088ded2fb8d895ed13bde4c90c69d9cda9af5dd84aa0be5'
	},
	{
		url: `${FILES}/manifest.json`,
		sha256: '2956eae9fbeb2d7177774686f6c8a434b161b8751e0368f91f7fc92b9349e862'
	},
	{
		url: `${FILES}/codec.wasm`,
		sha256: '2980387b9a3adfe92faf3f6c496bc188d68d454d00ab081c41e49ef354120f4d'
	},
	{
		url: `${FILES}/analyse.wasm.gz`,
		sha256: '8989a239fc21ba03d40dc2276981b6a1c0f1a8d306b97e4c41623f46c1ab642d'
	},
	{
		url: `${FILES}/emit.wasm.gz`,
		sha256: '75c4b10831bb308259b472e23c83bb89bfb1693361a5227b5f1bd0d173118c11'
	},
	{
		url: `${FILES}/link.wasm.gz`,
		sha256: 'f36db897a756f1b3864ce07cd7cdab192c13da2b5bce519ae83b7db3f62f8e36'
	},
	{
		url: `${FILES}/sysroot.bundle.gz`,
		sha256: '33536f2a271369e1548cf9ffe6d37810e9cd741d29fd29dcbf7c08022c532926'
	}
] as const;

/** A program's Rust with that of the documents it uses: the one it calls `kit` is its module kit,
 * whose src/lib.rs is src/kit/mod.rs. */
export function crateOf(
	files: Record<string, string>,
	uses: readonly { id: string; files: Record<string, string> }[]
): Record<string, string> {
	const rust = (all: Record<string, string>) =>
		Object.entries(all).filter(([path]) => path.endsWith('.rs'));
	const theirs = uses.flatMap(({ id, files }) =>
		rust(files).map(([path, text]) => {
			const own = path.replace(/^src\//, '').replace(/^lib\.rs$/, 'mod.rs');
			return [`src/${id}/${own}`, text] as const;
		})
	);
	return Object.fromEntries([...rust(files), ...theirs]);
}

/** What a program's build is known by: its Rust, file by file. '' when it has none. */
export function sourceHash(files: Record<string, string>): string {
	const rust = Object.keys(files)
		.filter((path) => path.endsWith('.rs'))
		.sort();
	if (!rust.length) return '';
	return bytesToHex(blake3(utf8ToBytes(JSON.stringify(rust.map((path) => [path, files[path]])))));
}

/** Whether these bytes are a program the engine may run: no way out of it, and its memory seen. */
export async function isProgram(bytes: Uint8Array<ArrayBuffer>): Promise<boolean> {
	// Bytes that are no module are the answer no, not an error.
	const module = await WebAssembly.compile(bytes).catch(() => null);
	if (!module || WebAssembly.Module.imports(module).length) return false;
	return WebAssembly.Module.exports(module).some((e) => e.kind === 'memory' && e.name === 'memory');
}
