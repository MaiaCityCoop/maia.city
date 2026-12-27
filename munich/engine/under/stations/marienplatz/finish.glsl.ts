// Marienplatz's own surfaces: the lacquered red ceiling of the mezzanine, its walls of white glass,
// polished granite underfoot, and the enamel behind the tracks. All of them read the place in the
// room; the numbers are metres.
import { ALONG, NOISE } from '../finish.glsl';

/**
 * Large lacquered sheets with a hair of shadow between them, as wide as a third of the way from one
 * row of lamps to the next, so that every lamp lies in the middle of its sheet.
 */
export const RED = {
	head: NOISE,
	paint: /* glsl */ `
	{
		vec2 cell = floor(vRoom.xz / vec2(1.2, 3.0));
		diffuseColor.rgb *= 0.94 + 0.12 * dice(cell);
		// Each sheet hangs a little by itself: its middle is lighter than its rims.
		vec2 on = abs(fract(vRoom.xz / vec2(1.2, 3.0)) - 0.5) * 2.0;
		diffuseColor.rgb *= 1.04 - 0.14 * smoothstep(0.75, 1.0, max(on.x, on.y));
		diffuseColor.rgb *= 1.0 - 0.9 * max(joint(vRoom.x, 1.2, 0.005), joint(vRoom.z, 3.0, 0.004));
		diffuseColor.rgb *= 0.94 + 0.1 * cloudy(vRoom.xz * 0.35);
	}`,
	polish: /* glsl */ `
		roughnessFactor = clamp(roughnessFactor + 0.08 * (dice(floor(vRoom.xz / vec2(1.2, 3.0)) + 5.0) - 0.5)
			+ 0.05 * (cloudy(vRoom.xz * vec2(1.3, 0.6)) - 0.5) + 0.6 * joint(vRoom.x, 1.2, 0.007), 0.1, 1.0);`
};

/** Panes of glass, white on their back, from a steel plinth up to a dark line under the ceiling. */
export const GLASS = (high: number) => ({
	head: NOISE,
	paint: /* glsl */ `
	{
		${ALONG}
		float pane = floor(along / 1.25);
		float row = floor(vRoom.y / 40.0);
		// Runs of grey panes between the white ones, as wide as the shops behind them.
		float grey = step(0.78, dice(vec2(floor(along / 6.25), 11.0 + row)));
		diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.44, 0.46), grey) * (0.96 + 0.06 * dice(vec2(pane, 4.0)));
		// Glass is a little green, and greener at its edges.
		float edge = joint(along, 1.25, 0.02);
		diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.86, 0.83), edge * 0.6);
		diffuseColor.rgb *= 1.0 - 0.88 * joint(along, 1.25, 0.004) * step(0.15, vRoom.y);
		diffuseColor.rgb *= 1.0 - 0.8 * joint(vRoom.y - 2.1, 40.0, 0.003);
		// What lies between two flights is stone, not glass.
		if (face.y < -0.35) diffuseColor.rgb = vec3(0.6) * (0.94 + 0.1 * cloudy(vRoom.xz));
		if (face.y > 0.35) diffuseColor.rgb = vec3(0.26, 0.255, 0.24) * (0.72 + 0.4 * cloudy(vRoom.xz * 1.6))
			* mix(1.0, 0.7 + 0.6 * dice(floor(vRoom.xz * 300.0)), 1.0 - smoothstep(0.002, 0.007, fwidth(vRoom.x) + fwidth(vRoom.z)))
			* (1.0 - 0.6 * joint(vRoom.y, 0.55, 0.003)) * (0.9 + 0.2 * dice(vec2(floor(vRoom.y / 0.55 + 0.5), 3.0)));
		// The plinth, and what brooms and shoes leave over it.
		float foot = 1.0 - smoothstep(0.148, 0.152, vRoom.y);
		if (vRoom.y > -0.01 && vRoom.y < 3.0) {
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.195), foot);
			diffuseColor.rgb *= 1.0 - 0.3 * exp(-max(vRoom.y - 0.15, 0.0) * 9.0) * cloudy(vec2(along * 3.0, 2.0));
			diffuseColor.rgb *= 1.0 - 0.94 * smoothstep(${(high - 0.05).toFixed(3)}, ${(high - 0.046).toFixed(3)}, vRoom.y)
				* (1.0 - smoothstep(${high.toFixed(3)}, ${(high + 0.02).toFixed(3)}, vRoom.y));
		}
	}`,
	polish: /* glsl */ `
		// Fingers and sleeves have dulled it at the height of a hand.
		roughnessFactor = clamp(roughnessFactor + 0.2 * smoothstep(0.45, 0.9, cloudy(vec2(dot(vRoom.xz, vec2(2.1, 1.7)), vRoom.y * 2.6)))
			* smoothstep(0.7, 1.0, vRoom.y) * smoothstep(1.7, 1.3, vRoom.y) + 0.4 * step(vRoom.y, 0.15), 0.05, 1.0);`
});
