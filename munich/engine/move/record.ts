// Every way of moving can be kept and filmed: the eye's path is noted down while somebody moves,
// and turned into the keys of a shot, so an episode flies the very path a person flew.
import type { HeightAt } from '../../city/height';
import { poseAt } from '../../film/path';
import type { Key, Shot } from '../../film/types';
import { type Cam, clamp, swing } from './wish';

/** Notes a second, and how many minutes are kept; the oldest are forgotten first. */
const RATE = 20;
const MOST = RATE * 60 * 10;
const WORDS = 7;
/** Metres in front of the eye where the camera is told to look. */
const AHEAD = 12;

export class Record {
	private readonly data = new Float32Array(MOST * WORDS);
	private from = 0;
	private count = 0;
	private rest = 0;

	/** Seconds that are kept. */
	get lasts(): number {
		return Math.max(this.count - 1, 0) / RATE;
	}

	clear(): void {
		this.from = this.count = this.rest = 0;
	}

	/** Notes where the eye is. Called once a frame; it keeps even steps whatever the frame rate. */
	note(cam: Cam, dt: number): void {
		this.rest += dt * RATE;
		if (this.count && this.rest < 1) return;
		// A slow frame leaves a gap: it is filled with the line between both ends.
		const missed = this.count ? Math.floor(this.rest) : 1;
		this.rest = this.count ? this.rest - missed : 0;
		if (missed > 1) this.at(this.lasts, last);
		for (let i = 1; i <= Math.min(missed, RATE); i++) {
			const t = i / missed;
			const k = ((this.from + this.count) % MOST) * WORDS;
			const mix = (a: number, b: number) => (missed > 1 ? a + (b - a) * t : b);
			this.data[k] = mix(last.x, cam.x);
			this.data[k + 1] = mix(last.y, cam.y);
			this.data[k + 2] = mix(last.z, cam.z);
			this.data[k + 3] = missed > 1 ? last.yaw + swing(last.yaw, cam.yaw) * t : cam.yaw;
			this.data[k + 4] = mix(last.pitch, cam.pitch);
			this.data[k + 5] = mix(last.roll, cam.roll);
			this.data[k + 6] = mix(last.fov, cam.fov);
			if (this.count < MOST) this.count++;
			else this.from = (this.from + 1) % MOST;
		}
	}

	/** Where the eye was `seconds` after the start of what is kept. */
	at(seconds: number, out: Cam): Cam {
		const u = clamp(seconds * RATE, 0, Math.max(this.count - 1, 0));
		const i = Math.min(Math.floor(u), Math.max(this.count - 2, 0));
		const a = ((this.from + i) % MOST) * WORDS;
		const b = ((this.from + Math.min(i + 1, this.count - 1)) % MOST) * WORDS;
		const t = u - i;
		const { data } = this;
		const mix = (k: number) => data[a + k]! + (data[b + k]! - data[a + k]!) * t;
		out.x = mix(0);
		out.y = mix(1);
		out.z = mix(2);
		out.yaw = data[a + 3]! + swing(data[a + 3]!, data[b + 3]!) * t;
		out.pitch = mix(4);
		out.roll = mix(5);
		out.fov = mix(6);
		return out;
	}
}

const last: Cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 0 };

/** A key that also tells the head's tip; the film ignores it until its camera can tip. */
export type Tipped = Key & { roll?: number };

const cm = (v: number) => Math.round(v * 100) / 100;

/** Heights in the film are over the ground below, both for the eye and for what it looks at. */
export function keyOf(cam: Cam, height: HeightAt): Tipped {
	const flat = Math.cos(cam.pitch) * AHEAD;
	const [x, z] = [cam.x + Math.sin(cam.yaw) * flat, cam.z - Math.cos(cam.yaw) * flat];
	const y = cam.y + Math.sin(cam.pitch) * AHEAD;
	return {
		eye: [cm(cam.x), cm(cam.y - height(cam.x, cam.z)), cm(cam.z)],
		look: [cm(x), cm(y - height(x, z)), cm(z)],
		fov: Math.round(cam.fov * 10) / 10,
		...(Math.abs(cam.roll) > 0.002 ? { roll: Math.round(cam.roll * 1000) / 1000 } : {})
	};
}

/** The second of a shot at which the film has done a share of its keys: it eases at both ends. */
export const whenAt = (share: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * share) / 3);

/**
 * The keys of a stretch of the record, spread evenly over its time: as few as keep the film's
 * smooth path within `off` metres of the one that was moved.
 */
export function keysOf(
	record: Record,
	height: HeightAt,
	from = 0,
	to = record.lasts,
	off = 0.06
): Tipped[] {
	const lasts = Math.max(to - from, 0.1);
	const spot = { ...last };
	// At the most one key for every note, which even follows a knock against a wall.
	const full = Math.max(Math.ceil(lasts * RATE) + 1, 4);
	for (let n = Math.max(4, Math.ceil(lasts)); ; n = Math.min(Math.ceil(n * 1.4), full)) {
		const keys = Array.from({ length: n }, (_, i) =>
			keyOf(record.at(from + (i / (n - 1)) * lasts, spot), height)
		);
		const shot = { keys, lasts: 1 } as unknown as Shot;
		let worst = 0;
		for (let k = 0; k <= lasts * 10; k++) {
			const share = Math.min(k / (lasts * 10), 1);
			const { eye } = poseAt(shot, whenAt(share));
			record.at(from + share * lasts, spot);
			const y = eye[1] + height(eye[0], eye[2]);
			worst = Math.max(worst, Math.hypot(eye[0] - spot.x, y - spot.y, eye[2] - spot.z));
		}
		if (worst <= off || n >= full) return keys;
	}
}

/** A whole shot from what somebody has just moved. */
export function shotOf(
	record: Record,
	height: HeightAt,
	shot: Omit<Shot, 'keys' | 'lasts' | 'cues'>,
	from = 0,
	to = record.lasts
): Shot {
	const keys = keysOf(record, height, from, to);
	return { ...shot, lasts: Math.round((to - from) * 10) / 10, keys, cues: [] };
}
