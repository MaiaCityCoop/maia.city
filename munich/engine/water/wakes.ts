// Rings on the water. Whatever moves through it leaves one ring after the other, each as old as
// the moment it was made; together they draw the arrow behind a swan, a boat or a swimmer. There
// is room for a few dozen at once, and the oldest give way.
//
//   wakes.follow('swan 3', (time, at) => { at.x = ...; at.z = ...; }, 0.4);   // moves by itself
//   wakes.drop(x, z, time, 1);                                             // a player's own boat
//
// Strength 1 is a rowing boat, 0.3 a duck. What follows a path is a function of time, so a film
// that jumps to a second finds the same rings; what is dropped is the player's own doing.
export const RINGS = 48;
/** Rings one follower keeps, and the seconds between two of them. */
const KEEPS = 10;
const BEAT = 0.42;
/** Seconds until a ring has run out. */
const LIFE = 9;

/** Metres a second a crest runs, and the whole group of them; waves from crest to crest. */
const CREST = 1.18;
const GROUP = 0.6;
const TURNS = 7;

export type Spot = { x: number; z: number };
export type Path = (time: number, at: Spot) => void;
type Follower = { path: Path; strength: number };

export class Wakes {
	/** x, z, second it was made, strength; the shader reads the same list. */
	readonly rings = new Float32Array(RINGS * 4).fill(0);
	/** How many of them are worth looking at right now. */
	alive = 0;
	private readonly dropped = new Float64Array(RINGS * 4);
	private next = 0;
	private readonly followers = new Map<string, Follower>();
	private readonly spot: Spot = { x: 0, z: 0 };

	follow(name: string, path: Path, strength = 1): void {
		this.followers.set(name, { path, strength });
	}
	forget(name: string): void {
		this.followers.delete(name);
	}
	/** One ring here and now. Feed it about every 0.4 m or 0.4 s of a boat's way. */
	drop(x: number, z: number, time: number, strength = 1): void {
		const i = this.next * 4;
		this.dropped[i] = x;
		this.dropped[i + 1] = z;
		this.dropped[i + 2] = time;
		this.dropped[i + 3] = strength;
		this.next = (this.next + 1) % RINGS;
	}

	/** Lists the living rings for this second: the player's own first, then the followers nearest
	 * to where one looks. */
	update(time: number, x: number, z: number): void {
		this.alive = 0;
		for (let i = 0; i < RINGS; i++) {
			const at = i * 4;
			const age = time - this.dropped[at + 2]!;
			if (this.dropped[at + 3]! > 0 && age >= 0 && age < LIFE)
				this.put(
					this.dropped[at]!,
					this.dropped[at + 1]!,
					this.dropped[at + 2]!,
					this.dropped[at + 3]!
				);
		}
		const { spot } = this;
		for (const { path, strength } of this.followers.values()) {
			path(time, spot);
			if (Math.abs(spot.x - x) > 160 || Math.abs(spot.z - z) > 160) continue;
			// Rings are born on a fixed beat, or they would crawl along with whoever makes them.
			const beat = Math.floor(time / BEAT);
			for (let k = 0; k < KEEPS && this.alive < RINGS; k++) {
				const born = (beat - k) * BEAT;
				path(born, spot);
				this.put(spot.x, spot.z, born, strength);
			}
		}
	}

	private put(x: number, z: number, born: number, strength: number): void {
		if (this.alive >= RINGS) return;
		const i = this.alive++ * 4;
		this.rings[i] = x;
		this.rings[i + 1] = z;
		this.rings[i + 2] = born;
		this.rings[i + 3] = strength;
	}

	/** Height of all rings at a place. */
	height(x: number, z: number, time: number): number {
		let sum = 0;
		for (let i = 0; i < this.alive * 4; i += 4) {
			const dx = x - this.rings[i]!;
			const dz = z - this.rings[i + 1]!;
			const age = time - this.rings[i + 2]!;
			const reach = 1.4 + GROUP * age * 1.5;
			const off2 = dx * dx + dz * dz;
			if (age < 0 || age > LIFE || off2 > reach * reach * 4) continue;
			const off = Math.sqrt(off2);
			const wide = 0.35 + 0.13 * age;
			const front = (off - 0.2 - GROUP * age) / wide;
			sum +=
				((this.rings[i + 3]! * 0.035 * Math.cos(TURNS * (off - CREST * age))) / (1 + 0.55 * age)) *
				Math.exp(-front * front) *
				(1 - age / LIFE);
		}
		return sum;
	}
}

/** The one ring everybody feeds. */
export const wakes = new Wakes();

export const WAKES_GLSL = /* glsl */ `
uniform vec4 uRings[${RINGS}];
uniform int uRingCount;
/** Slope and height of all rings. */
vec3 ringsOn(vec2 at) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < uRingCount; i++) {
		vec4 ring = uRings[i];
		vec2 to = at - ring.xy;
		float age = uTime - ring.z;
		float reach = 2.8 + ${(GROUP * 3).toFixed(3)} * age;
		float off2 = dot(to, to);
		if (off2 > reach * reach || age > ${LIFE.toFixed(1)}) continue;
		float off = sqrt(off2) + 1e-4;
		float front = (off - 0.2 - ${GROUP.toFixed(3)} * age) / (0.35 + 0.13 * age);
		float high = ring.w * 0.035 / (1.0 + 0.55 * age) * exp(-front * front) * (1.0 - age / ${LIFE.toFixed(1)});
		float turn = ${TURNS.toFixed(1)} * (off - ${CREST.toFixed(3)} * age);
		sum += vec3(-sin(turn) * ${TURNS.toFixed(1)} * high * to / off, cos(turn) * high);
	}
	return sum;
}
`;
