// Opens a timetable zip and reads its tables row by row, so that a table of 190 MB costs no more
// memory than its own bytes.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

type Row = (name: string) => string;
export type Tables = {
	has(name: string): boolean;
	each(name: string, row: (get: Row) => void): void;
};

const END = 0x06054b50;

/** Where each file of the zip lies, from the list at its end. */
function files(zip: Buffer): Map<string, () => Buffer> {
	let end = zip.length - 22;
	while (zip.readUInt32LE(end) !== END) end--;
	const out = new Map<string, () => Buffer>();
	let at = zip.readUInt32LE(end + 16);
	for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
		const packed = zip.readUInt16LE(at + 10) !== 0;
		const size = zip.readUInt32LE(at + 20);
		const whole = zip.readUInt32LE(at + 24);
		const [name, extra, note] = [28, 30, 32].map((k) => zip.readUInt16LE(at + k)) as [
			number,
			number,
			number
		];
		const local = zip.readUInt32LE(at + 42);
		out.set(zip.toString('utf8', at + 46, at + 46 + name), () => {
			const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
			const raw = zip.subarray(from, from + size);
			return packed ? inflateRawSync(raw, { maxOutputLength: whole + 1 }) : raw;
		});
		at += 46 + name + extra + note;
	}
	return out;
}

/** One line of a table in its cells; a cell in quotes may hold commas and doubled quotes. */
export function cells(line: string): string[] {
	if (!line.includes('"')) return line.split(',');
	const out: string[] = [];
	const cell = /(?:"((?:[^"]|"")*)"|([^,]*))(,|$)/g;
	for (let m = cell.exec(line); m; m = cell.exec(line)) {
		out.push(m[1] === undefined ? m[2]! : m[1].replaceAll('""', '"'));
		if (!m[3]) break;
	}
	return out;
}

export function openZip(path: string): Tables {
	const all = files(readFileSync(path));
	return {
		has: (name) => all.has(name),
		each(name, row) {
			const open = all.get(name);
			if (!open) throw new Error(`${path} has no ${name}`);
			const bytes = open();
			let head: Map<string, number> | undefined;
			for (let at = 0; at < bytes.length; ) {
				let end = bytes.indexOf(10, at);
				if (end < 0) end = bytes.length;
				const line = bytes.toString('utf8', at, bytes[end - 1] === 13 ? end - 1 : end);
				at = end + 1;
				if (!line) continue;
				const now = cells(head ? line : line.replace(/^\uFEFF/, ''));
				if (!head) head = new Map(now.map((n, i) => [n, i]));
				else row((n) => now[head!.get(n) ?? -1] ?? '');
			}
		}
	};
}
