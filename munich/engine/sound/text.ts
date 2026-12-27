// The generators as one text for the sound thread. The city also ships as a single script that has
// no second file to load one from, so the thread's program is written from the functions
// themselves: what a film tool renders and what a visitor hears is the same code to the letter.
import { DATA, MAKERS } from './kit';

/** The name under which the page finds the mixer on the sound thread. */
export const WORKLET = 'munich-sound';

/** Puts the generators together; gives a mixer once it knows the rate. */
export const mixText = () => `((rate) => {
	const kit = { rate, ...${JSON.stringify(DATA)} };
	for (const make of [${MAKERS.map(String).join(',\n')}]) Object.assign(kit, make(kit));
	return kit.mix;
})`;

/**
 * The program of the sound thread. It has one door for words from the page, two ways out (both
 * ears, and what the walls hear), and falls silent by itself when no word comes any more, as when
 * a film is paused or a page sleeps. Every few seconds it says how much of its time it works; the
 * thread has no finer clock than milliseconds, but over a thousand blocks they add up.
 */
export const threadText = () => `
const newMix = ${mixText()};
class Munich extends AudioWorkletProcessor {
	constructor() {
		super();
		this.mix = newMix(sampleRate);
		this.room = new Float32Array(128);
		this.since = 1e9;
		this.loud = 0;
		this.work = 0;
		this.done = 0;
		this.port.onmessage = ({ data }) => {
			if (data === 'end') this.over = true;
			else if (data === 'stop') this.since = 1e9;
			else { this.mix.tell(data); this.since = 0; }
		};
	}
	process(_, [ears, walls]) {
		if (this.over) return false;
		const n = ears[0].length;
		this.since += n / sampleRate;
		const goal = this.since < 0.5 ? 1 : 0;
		if (!goal && this.loud < 1e-4) { if (this.told) { this.mix.stop(); this.told = false; } return true; }
		this.told = true;
		const start = Date.now();
		this.mix.render(ears[0], ears[1] || this.room, walls[0], n);
		this.work += Date.now() - start;
		this.done += n;
		if (this.done >= 3 * sampleRate) {
			this.port.postMessage((this.work / 1000) * (sampleRate / this.done));
			this.work = this.done = 0;
		}
		const step = 1 - Math.exp(-1 / (0.05 * sampleRate));
		let loud = this.loud;
		for (let i = 0; i < n; i++) {
			loud += step * (goal - loud);
			ears[0][i] *= loud;
			if (ears[1]) ears[1][i] *= loud;
			walls[0][i] *= loud;
		}
		this.loud = loud;
		return true;
	}
}
registerProcessor('${WORKLET}', Munich);
`;
