// The smallest program there can be: whatever it is asked, it answers with this head.
const name = (s: string) => [s.length, ...new TextEncoder().encode(s)];
const long = (n: number) => [(n & 127) | 128, n >> 7];
const section = (id: number, bytes: number[]) => [id, ...long(bytes.length), ...bytes];

/** `head` lies at 0 of its 64 KB, as 32-bit numbers, and `after` right behind it. */
export function answering(head: number[], after: Uint8Array = new Uint8Array()) {
	const data = [...new Uint8Array(new Uint32Array(head).buffer), ...after];
	return new Uint8Array([
		...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
		...section(1, [2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 0, 1, 0x7f]), // (i32) -> i32, () -> i32
		...section(3, [3, 0, 0, 1]),
		...section(5, [1, 0, 1]),
		...section(7, [
			...[4, ...name('memory'), 2, 0, ...name('door'), 0, 0],
			...[...name('run'), 0, 1, ...name('why'), 0, 2]
		]),
		// door: room at 1024; run and why: the head
		...section(10, [3, 5, 0, 0x41, 0x80, 0x08, 0x0b, 4, 0, 0x41, 0, 0x0b, 4, 0, 0x41, 0, 0x0b]),
		...section(11, [1, 0, 0x41, 0, 0x0b, ...long(data.length), ...data])
	]);
}
