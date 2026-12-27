// Arithmetic every browser does alike. The match is played anew in every visitor's browser, and one
// last digit that differs would soon be another match, with other goals than the crowd cheers for.
// So the game uses only sums, products, quotients and roots, whose results the standard fixes to
// the last bit; no sine, no power, no hypot. A gate reads these files and holds them to it.

export const clamp = (v: number, low: number, high: number): number =>
	v < low ? low : Math.min(v, high);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const long = (x: number, z: number): number => Math.sqrt(x * x + z * z);
/** 1 at 0 and falling like a bell; stands for an exponential. */
export const fades = (v: number): number => 1 / (1 + v + v * v * 0.5 + v * v * v * 0.17);

/** Dice with a seed: the same throws in the same order, everywhere. */
export class Dice {
	constructor(private state: number) {}
	/** 0 up to 1. */
	next(): number {
		this.state = (this.state + 0x6d2b79f5) | 0;
		let t = this.state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	}
	within(low: number, high: number): number {
		return low + (high - low) * this.next();
	}
	/** Around 0, hardly ever beyond 2: how far a kick goes astray. */
	about(): number {
		return (this.next() + this.next() + this.next() - 1.5) * 1.7;
	}
	chance(share: number): boolean {
		return this.next() < share;
	}
}
