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

/** Parts of a file by their number. Behind the last one that is known come exceptions, and whatever
 * WebAssembly will learn next: nobody has looked at what that may take, so nobody may bring it. */
const [TYPES, TABLES, MEMORY, KNOWN] = [1, 4, 5, 12];
/** What a type begins with when it is a function, and when a table holds functions. */
const [FUNCTION, HOLDS] = [0x60, 0x70];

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

/** The parts of a file, one after the other: what they are and where what they say begins. */
function* partsOf(bytes: Uint8Array): Generator<readonly [id: number, from: number]> {
	for (let at = 8; at < bytes.length; ) {
		const [size, from] = number(bytes, at + 1);
		yield [bytes[at]!, from];
		at = from + size;
	}
}

/** The most that a memory or a table may ever have, and where the next one begins. Bit 0: it names
 * a most. Bit 1: threads share it. Bit 2: it counts in 64 bits. */
function mostOf(bytes: Uint8Array, flags: number): [most: number, next: number] | null {
	return bytes[flags] === 1 ? number(bytes, number(bytes, flags + 1)[1]) : null;
}

/** The most pages its own memory may ever have, or null when it does not say. */
export function pagesOf(bytes: Uint8Array): number | null {
	const from = [...partsOf(bytes)].find(([id]) => id === MEMORY)?.[1];
	if (from === undefined) return null;
	const [count, flags] = number(bytes, from);
	return count === 1 ? (mostOf(bytes, flags)?.[0] ?? null) : null;
}

/** The most places all its tables may ever have, or null when they do not say. They lie outside the
 * memory, eight bytes and more for each, and are there before its first line runs. */
function placesOf(bytes: Uint8Array, from: number): number | null {
	let [count, at] = number(bytes, from);
	let sum = 0;
	for (; count > 0; count--) {
		const most = bytes[at] === HOLDS ? mostOf(bytes, at + 1) : null;
		if (!most) return null;
		sum += most[0];
		at = most[1];
	}
	return sum;
}

/** Whether all its types are functions of plain numbers. Structs and arrays lie outside its memory
 * and can hang on each other without end. */
function plainTypes(bytes: Uint8Array, from: number): boolean {
	let [count, at] = number(bytes, from);
	for (; count > 0; count--) {
		if (bytes[at++] !== FUNCTION) return false;
		for (const _ of ['takes', 'gives']) {
			const [many, first] = number(bytes, at);
			// i32, i64, f32, f64 and v128 are 0x7f to 0x7b.
			if (bytes.subarray(first, first + many).some((t) => t < 0x7b || t > 0x7f)) return false;
			at = first + many;
		}
	}
	return true;
}

/** What it would take beside what can be counted while it runs. */
function greedOf(bytes: Uint8Array): string[] {
	const wrong: string[] = [];
	const pages = pagesOf(bytes);
	for (const [id, from] of partsOf(bytes)) {
		if (id > KNOWN) wrong.push(`it has a part ${id}, which nobody here knows`);
		else if (id === TYPES && !plainTypes(bytes, from))
			wrong.push('it makes things of its own outside its memory');
		else if (id === TABLES) {
			const places = placesOf(bytes, from);
			if (places === null) wrong.push('a table names no most for its places');
			else if (places > MOST.places)
				wrong.push(`its tables may have ${places} places, more than ${MOST.places}`);
		}
	}
	if (pages === null) wrong.push('its memory names no most, or is shared');
	else if (pages > MOST.pages) wrong.push(`it may take ${pages} pages, more than ${MOST.pages}`);
	return wrong;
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
	return [...wrong, ...greedOf(bytes)].slice(0, 8);
}

/** The fingerprint a file has in the repository's list. */
export async function printOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
