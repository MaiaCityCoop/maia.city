// The standing wave of the Eisbach. The stream shoots out from under the Prinzregentenstraße, down
// a short glassy ramp, and climbs one steep wall of water that never moves on. Its middle stays
// green and smooth, there one surfs; its shoulders break, the eastern one a good deal further up
// the stream; behind it everything is foam. The same numbers shape the picture (GLSL below) and
// the water a surfer stands on.
//
// Place and width follow the map (the bridge's northern edge, the walls), the shape two
// photographs of 2014 and 2022; the height of a metre and the speed are assumed, not measured.
import type { Pt } from '../../city/geo';

export const WAVE = {
	/** The middle of the crest, and the way the water runs. */
	at: [911.4, -680.4] as Pt,
	down: [0.02, -0.9998] as Pt,
	/** Half of the stream's width here, wall to wall. */
	half: 5.9,
	/** From the trough before it to its crest about 1.15 m; assumed. */
	crest: 0.93,
	trough: 0.22,
	/** Metres a second down the ramp. */
	speed: 4.2
} as const;

const bump = (u: number, wide: number) => Math.exp(-((u / wide) ** 2));

export type WaveHere = { lift: number; foam: number; speed: number };

/** Metres down the stream from the crest, and across it to the right bank's side. */
export const waveSpot = (x: number, z: number): [number, number] => {
	const [px, pz] = [x - WAVE.at[0], z - WAVE.at[1]];
	return [px * WAVE.down[0] + pz * WAVE.down[1], pz * WAVE.down[0] - px * WAVE.down[1]];
};

/** How far up the stream the crest stands at a share of the way to the east (+) or west (-) wall. */
const lean = (e: number) => e * e * (1 + 1.5 * Math.max(e, 0));
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Lift of the surface over the stream's own fall, foam 0..1, and speed; false when far from it. */
export function waveAt(x: number, z: number, time: number, out: WaveHere): boolean {
	const px = x - WAVE.at[0];
	const pz = z - WAVE.at[1];
	if (px * px + pz * pz > 700) return false;
	const far = px * WAVE.down[0] + pz * WAVE.down[1];
	const v = pz * WAVE.down[0] - px * WAVE.down[1];
	const e = Math.min(Math.max(v / WAVE.half, -1), 1);
	// The crest is not a ruler, and never quite stands still.
	const u = far + lean(e) - 0.16 * Math.sin(v * 0.62 + 0.8) - 0.07 * Math.sin(time * 2.3 + v);
	const breath = 1 + 0.05 * Math.sin(time * 1.7 + v * 0.7) + 0.035 * Math.sin(time * 2.9 - v * 1.3);
	const shoulder = smooth(0.35, 0.8, Math.abs(e));
	const high = WAVE.crest * breath * (1 - 0.24 * shoulder);
	const start = 0.7 - 1.5 * shoulder;
	out.foam = smooth(start, start + 0.6, u) * Math.exp(-Math.max(u - 2, 0) / 6.5);
	out.lift =
		high * bump(u, u < 0 ? 1.5 : 1.25) -
		WAVE.trough * bump(u + 3, 1.7) -
		0.17 * bump(u - 3, 1.2) +
		0.22 * bump(u - 5.3, 1.4) +
		0.1 * bump(u - 9.4, 1.6) +
		// Behind it nothing holds a shape for longer than a moment.
		out.foam *
			(0.09 * Math.sin(1.9 * u - 5.1 * time + 2.1 * Math.sin(0.9 * v + 1.3 * time)) +
				0.07 * Math.sin(1.7 * v + 1.9 * time + 0.8 * u) * Math.sin(0.9 * u - 3.3 * time) +
				0.03 * Math.sin(4.3 * u - 8.7 * time + 2.7 * v));
	out.speed = WAVE.speed * bump(Math.min(u + 1, 0), 5) * (u > 0 ? Math.exp(-u / 6) : 1);
	return true;
}

const f = (v: number) => v.toFixed(4);
export const WAVE_GLSL = /* glsl */ `
float bump_(float u, float wide) { return exp(-(u * u) / (wide * wide)); }
/** x lift, y foam, z how glassy the ramp is; nothing far from the wave. */
vec3 eisbachWave(vec2 at) {
	vec2 p = at - vec2(${f(WAVE.at[0])}, ${f(WAVE.at[1])});
	if (dot(p, p) > 700.0) return vec3(0.0);
	vec2 down = vec2(${f(WAVE.down[0])}, ${f(WAVE.down[1])});
	float v = p.y * down.x - p.x * down.y;
	float e = clamp(v / ${f(WAVE.half)}, -1.0, 1.0);
	float u = dot(p, down) + e * e * (1.0 + 1.5 * max(e, 0.0)) - 0.16 * sin(v * 0.62 + 0.8) - 0.07 * sin(uTime * 2.3 + v);
	float breath = 1.0 + 0.05 * sin(uTime * 1.7 + v * 0.7) + 0.035 * sin(uTime * 2.9 - v * 1.3);
	float shoulder = smoothstep(0.35, 0.8, abs(e));
	float high = ${f(WAVE.crest)} * breath * (1.0 - 0.24 * shoulder);
	float start = 0.7 - 1.5 * shoulder;
	float foam = smoothstep(start, start + 0.6, u) * exp(-max(u - 2.0, 0.0) / 6.5);
	float lift = high * bump_(u, u < 0.0 ? 1.5 : 1.25) - ${f(WAVE.trough)} * bump_(u + 3.0, 1.7)
		- 0.17 * bump_(u - 3.0, 1.2) + 0.22 * bump_(u - 5.3, 1.4) + 0.1 * bump_(u - 9.4, 1.6)
		+ foam * (0.09 * sin(1.9 * u - 5.1 * uTime + 2.1 * sin(0.9 * v + 1.3 * uTime))
			+ 0.07 * sin(1.7 * v + 1.9 * uTime + 0.8 * u) * sin(0.9 * u - 3.3 * uTime)
			+ 0.03 * sin(4.3 * u - 8.7 * uTime + 2.7 * v));
	float glass = smoothstep(-9.0, -7.0, u) * (1.0 - smoothstep(start - 0.3, start + 0.3, u));
	return vec3(lift, foam, glass);
}
`;
