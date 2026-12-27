// Reads a .wasm file before anything of it runs: what it asks for, what it gives, how much memory
// it may ever take. Whatever is not on the list is refused, and the reason is said in one line.
import { MOST } from './contract';

/** All a module may ask of its host: two questions about its own place. */
export const IMPORTS = ['city.floor', 'city.solid'] as const;
/** What it has to give. `memory` is its own; the two places are where messages are read and left. */
export const EXPORTS = {
	memory: 'memory',
	city_abi: 'function',
	city_in: 'function',
	city_out: 'function',
	city_start: 'function',
	city_step: 'function'
} as const;

const MEMORY = 5;

/** A number as WASM writes it, and where the next one begins. */
function number(bytes: Uint8Array, at: number): [value: number, next: number] {
	let [value, shift] = [0, 0];
	for (let i = at; i < Math.min(at + 5, bytes.length); i++) {
		value += (bytes[i]! & 127) * 2 ** shift;
		shift += 7;
		if (bytes[i]! < 128) return [value, i + 1];
	}
	throw new Error('a number in it has no end');
}

/** The most pages its own memory may ever have, or null when it does not say. */
export function pagesOf(bytes: Uint8Array): number | null {
	let at = 8;
	while (at < bytes.length) {
		const id = bytes[at]!;
		const [size, from] = number(bytes, at + 1);
		if (id === MEMORY) {
			const [count, flags] = number(bytes, from);
			// Bit 0: it names a most. Bit 1: threads share it. Bit 2: it counts in 64 bits.
			if (count !== 1 || bytes[flags] !== 1) return null;
			const [, most] = number(bytes, flags + 1);
			return number(bytes, most)[0];
		}
		at = from + size;
	}
	return null;
}

/** Every reason not to start this file; empty when it may. */
export function wrongWith(bytes: Uint8Array<ArrayBuffer>): string[] {
	if (bytes.length > MOST.file) return [`it has ${bytes.length} bytes, more than ${MOST.file}`];
	let module: WebAssembly.Module;
	try {
		module = new WebAssembly.Module(bytes);
	} catch {
		return ['it is no WebAssembly'];
	}
	const wrong: string[] = [];
	for (const { module: from, name, kind } of WebAssembly.Module.imports(module))
		if (kind !== 'function' || !(IMPORTS as readonly string[]).includes(`${from}.${name}`))
			wrong.push(`it asks for ${from}.${name}, which nobody gives`.slice(0, 120));
	const has = new Map(WebAssembly.Module.exports(module).map((e) => [e.name, e.kind]));
	for (const [name, kind] of Object.entries(EXPORTS))
		if (has.get(name) !== kind) wrong.push(`it has no ${kind} called ${name}`);
	const pages = pagesOf(bytes);
	if (pages === null) wrong.push('its memory names no most, or is shared');
	else if (pages > MOST.pages) wrong.push(`it may take ${pages} pages, more than ${MOST.pages}`);
	return wrong.slice(0, 8);
}

/** The fingerprint a file has in the repository's list. */
export async function printOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
