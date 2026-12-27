// Numbers that lie near each other, written as the steps between them, their low bytes first and
// their high bytes after: so a zipped tile is a quarter smaller than with the numbers as they are.

const BYTES = 3;

/** The steps of a list; `apart` is the distance to the number each one is measured from. */
export function wound(list: ArrayLike<number>, apart = 1): Uint8Array {
	const out = new Uint8Array(list.length * BYTES);
	for (let i = 0; i < list.length; i++) {
		const step = list[i]! - (i < apart ? 0 : list[i - apart]!);
		const code = step < 0 ? -step * 2 - 1 : step * 2;
		if (code >= 1 << 24) throw new Error(`a step of ${step} is too long`);
		for (let k = 0; k < BYTES; k++) out[k * list.length + i] = (code >> (8 * k)) & 255;
	}
	return out;
}

export function unwound<T extends Int32Array | Uint32Array | Uint16Array>(
	bytes: Uint8Array,
	Kind: new (length: number) => T,
	apart = 1
): T {
	const length = bytes.length / BYTES;
	const out = new Kind(length);
	for (let i = 0; i < length; i++) {
		const code = bytes[i]! | (bytes[length + i]! << 8) | (bytes[2 * length + i]! << 16);
		out[i] = (code & 1 ? -(code + 1) / 2 : code / 2) + (i < apart ? 0 : out[i - apart]!);
	}
	return out;
}
