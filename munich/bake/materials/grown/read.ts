// Reads a file of materials the way the city's worker does: every picture unpacked to full size.
import { PhotonImage } from '@cf-wasm/photon/node';
import { readFileSync } from 'node:fs';
import { unpack } from '../../../city/pack';
import { type MaterialName, PICTURES, SIDE } from '../../../engine/materials/names';
import type { Level } from '../../../engine/materials/squeeze';

const HOME = new URL('../../../assets/materials/', import.meta.url).pathname;

/** The pixels of a picture file at the city's size; smaller ones are drawn larger, softly. */
async function pixels(file: Uint8Array): Promise<Uint8Array> {
	// Photon alone smooths some lossy WebP files (gravel: 2 instead of 26 between neighbours); Bun
	// reads them as browsers do.
	const image = PhotonImage.new_from_byteslice(await new Bun.Image(file).png().bytes());
	const [side, raw] = [image.get_width(), image.get_raw_pixels()];
	image.free();
	if (side === SIDE) return raw;
	const by = side / SIDE;
	const out = new Uint8Array(SIDE * SIDE * 4);
	for (let y = 0, i = 0; y < SIDE; y++)
		for (let x = 0; x < SIDE; x++, i += 4) {
			const [u, v] = [(x + 0.5) * by - 0.5, (y + 0.5) * by - 0.5];
			const [x0, y0] = [Math.floor(u), Math.floor(v)];
			const [fx, fy] = [u - x0, v - y0];
			const at = (dx: number, dy: number, c: number) =>
				raw[(((y0 + dy + side) % side) * side + ((x0 + dx + side) % side)) * 4 + c]!;
			for (let c = 0; c < 4; c++)
				out[i + c] =
					(at(0, 0, c) * (1 - fx) + at(1, 0, c) * fx) * (1 - fy) +
					(at(0, 1, c) * (1 - fx) + at(1, 1, c) * fx) * fy;
		}
	return out;
}

export type Shelf = (name: MaterialName) => Promise<Level>;
/** Opens grown.bin, grown-small.bin or a path; each material is unpacked when it is asked for. */
export function open(file: string): Shelf {
	const path = file.includes('/') ? file : HOME + file;
	const { arrays } = unpack(new Uint8Array(readFileSync(path)).buffer);
	return async (name) => {
		const [photo, right, up, rough, depth] = await Promise.all(
			PICTURES.map((p) => pixels(arrays[`${name}.${p}`] as Uint8Array))
		);
		const lean = right!;
		for (let i = 0; i < lean.length; i += 4) {
			photo![i + 3] = rough![i]!;
			lean[i + 1] = up![i]!;
			lean[i + 2] = depth![i]!;
		}
		return { side: SIDE, photo: photo!, lean };
	};
}
