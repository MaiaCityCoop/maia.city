// The one compiler of the engine's programs: Sabi, rustc's front end and Cranelift as pure WASM,
// run by the browser that first opens a program. One pinned release, kept in our own storage.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

const RELEASE = 'nightly-2026-12-20';
export const RELEASE_URL = `https://github.com/iamacoffeepot/sabi/releases/download/${RELEASE}`;

/** The hash of engine/abi/abi.rs, which is compiled into every program: another door, another
 * build. A test holds the two together. */
export const ABI = 'd36f17041c4a26c1b059802edac5135ac41d33539e930e15a929960e35a904e2';
export const COMPILER = `sabi-${RELEASE}-${ABI.slice(0, 12)}`;

/** The compiler's large files with their SHA-256, as the release publishes them. */
export const ASSETS = [
	{
		file: 'analyse.wasm.gz',
		sha256: '8989a239fc21ba03d40dc2276981b6a1c0f1a8d306b97e4c41623f46c1ab642d',
		size: 24182169,
		/** What the compiler itself calls these bytes. */
		key: 'assets/analyse.wasm.gz?d=425663c231c489b0d8e88c70c820b766a23d6c19f35e6fd41c573ab9e0e7d861'
	},
	{
		file: 'emit.wasm.gz',
		sha256: '75c4b10831bb308259b472e23c83bb89bfb1693361a5227b5f1bd0d173118c11',
		size: 1861174,
		/** What the compiler itself calls these bytes. */
		key: 'assets/emit.wasm.gz?d=8d9791628c479d75be88756eee2d2c50a6e3c7ab0b6843340cef824c8aa4d7ba'
	},
	{
		file: 'link.wasm.gz',
		sha256: 'f36db897a756f1b3864ce07cd7cdab192c13da2b5bce519ae83b7db3f62f8e36',
		size: 2890303,
		/** What the compiler itself calls these bytes. */
		key: 'assets/link.wasm.gz?d=524580be949c62a934f0808205b11ffc92f5fb5c2a047e6840891842764cf0af'
	},
	{
		file: 'sysroot.bundle.gz',
		sha256: '33536f2a271369e1548cf9ffe6d37810e9cd741d29fd29dcbf7c08022c532926',
		size: 34955599,
		/** What the compiler itself calls these bytes. */
		key: 'assets/sysroot.bundle.gz?d=4c440a0439da8a29da36e13e75b5ca292158334d27e83ba0e75321df4b0c2af8'
	}
] as const;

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
