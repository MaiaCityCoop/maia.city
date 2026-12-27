// What an eye would find in a picture of film grain: its weight, its strength, whether it is like
// itself some pixels away, and whether it lies in clouds. A grain is 0 at rest, about 1 at its most.
import { GRAINS, UNIT } from '../grain';

export function eyed(data: Uint8Array) {
	const n = GRAINS;
	const at = (x: number, y: number) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + 1]!;
	const value = (x: number, y: number) => (at(x, y) - 128) / UNIT;
	let [sum, square] = [0, 0];
	for (let y = 0; y < n; y++)
		for (let x = 0; x < n; x++) {
			sum += value(x, y);
			square += value(x, y) ** 2;
		}
	const alike = (dx: number, dy: number) => {
		let s = 0;
		for (let y = 0; y < n; y++)
			for (let x = 0; x < n; x++) s += value(x, y) * value(x + dx, y + dy);
		return s / square;
	};
	let clouds = 0;
	for (let by = 0; by < n; by += 16)
		for (let bx = 0; bx < n; bx += 16) {
			let s = 0;
			for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) s += value(bx + x, by + y);
			clouds += (s / 256) ** 2;
		}
	return {
		mean: sum / n / n,
		power: square / n / n,
		alike,
		clouds: Math.sqrt(clouds / (n / 16) ** 2)
	};
}
