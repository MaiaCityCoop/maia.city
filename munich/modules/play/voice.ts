// The sounds of games, played from where they happen; the worker of a game has made their waves
// (draw/waves.ts). They come out of the city's loudspeaker switch: whoever has muted the city hears
// none, and nothing sounds before the visitor has touched the page.
import type { PerspectiveCamera, Vector3 } from 'three';
import { RATE, type SoundName, SOUNDS } from '../door/contract';
import type { Waves } from '../door/player';

/** What engine/sound remembers of the visitor's choice. */
const muted = (): boolean => {
	try {
		return localStorage.getItem('munich-sound') === 'off';
	} catch {
		return false;
	}
};

export class Voices {
	private context?: AudioContext;
	private readonly waves = new Map<SoundName, AudioBuffer>();
	/** The waves as numbers, handed over by the first game that starts. */
	made?: Waves;

	/** Only counts a touch that has been; browsers keep a page silent until then. */
	private open(): AudioContext | undefined {
		if (typeof AudioContext === 'undefined' || muted()) return;
		const { userActivation } = navigator as { userActivation?: { hasBeenActive: boolean } };
		if (userActivation && !userActivation.hasBeenActive) return;
		this.context ??= new AudioContext({ latencyHint: 'interactive' });
		if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
		return this.context;
	}

	play(name: SoundName, at: Vector3, loud: number, pitch: number, ears: PerspectiveCamera): void {
		const far = at.distanceTo(ears.position);
		if (far > 90) return;
		const context = this.open();
		if (!context) return;
		let wave = this.waves.get(name);
		if (!wave) {
			const made = this.made?.[SOUNDS.indexOf(name)];
			if (!made) return;
			wave = context.createBuffer(1, made.length, RATE);
			wave.copyToChannel(made, 0);
			this.waves.set(name, wave);
		}
		const [source, gain, side] = [
			context.createBufferSource(),
			context.createGain(),
			context.createStereoPanner()
		];
		source.buffer = wave;
		source.playbackRate.value = pitch;
		gain.gain.value = (0.5 * loud) / Math.max(1, far / 1.6);
		const e = ears.matrixWorld.elements;
		const p = ears.position;
		const right = (at.x - p.x) * e[0]! + (at.y - p.y) * e[1]! + (at.z - p.z) * e[2]!;
		side.pan.value = (0.8 * right) / Math.max(far, 0.5);
		source.connect(gain).connect(side).connect(context.destination);
		// Sound needs its time too: a ball that lands far away is heard later.
		source.start(context.currentTime + far / 340);
	}

	dispose(): void {
		void this.context?.close();
		this.context = undefined;
	}
}
