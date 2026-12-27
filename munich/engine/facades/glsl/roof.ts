// Everything of a house that is no wall: its roof (roofing.ts), and what is modelled on it.
import { ROOFING } from './roofing';

export const ROOF = /* glsl */ `${ROOFING}
/** Mouldings, zinc, awnings: whatever is modelled and needs no pattern of its own. */
void stuff(float kind, float seed) {
	vec4 g = texture2D(uGrain, vAt * 0.31 + seed * 0.013);
	// A fire wall over its neighbour's roof: the map of heights is too coarse to see that it stands
	// free, and takes most of the sky from it. The picture must not (light.ts, SHARE).
	if (kind < 9.5 && vKind.w > 63.5) fFree = 1.0;
	if (kind < 8.5) weather(vAt.x, vAt.y, vAt.y + 3.0, dice(seed, 1.0, 5.0));
	else if (kind < 9.5) bricks(vAt.x, vAt.y);
	else if (kind < 10.5) {
		fTone *= 0.9 + 0.2 * g.a;
		// Teeth under the cornice of a rich house, each with its shade beside it.
		if (vKind.w > 7.5) fTone *= 1.0 - 0.27 * bars(vAt.x, 0.19, 0.045, fPx.x);
	}
	else if (kind < 11.5) {
		fTone *= 0.9 + 0.2 * g.a;
		fRough = 0.48;
		// The slats of a shutter.
		if (vKind.w > 7.5) fTone *= 1.0 - mix(0.3, 0.62 * smoothstep(0.55, 1.0, fract(vAt.y / 0.055)), 1.0 - smoothstep(0.015, 0.04, fPx.y));
	} else if (kind > 14.5) {
		// A hanging sign: the shop's name as large as it goes, upright boards read from the top down.
		vec2 p = (vAt - vSize.xy * 0.5) * vec2(-1.0, 1.0);
		vec2 h = vSize.xy * 0.5;
		bool tall = h.y > h.x * 1.5;
		if (tall) p = vec2(p.y, -p.x);
		float sells = floor(seed + 0.5);
		float high = min(0.5, (tall ? h.y : h.x) * 1.84 / max(nameWide(sells) * 8.0, 0.5));
		bool light = dot(fTone, vec3(0.33)) > 0.3;
		float edge = 1.0 - box(vAt - vSize.xy * 0.5, h - 0.03);
		vec3 ink = light ? vec3(0.03, 0.03, 0.04) : vec3(0.8, 0.77, 0.68);
		float letter = letters(p, sells, high);
		vec4 ware = vec4(0.0);
		if (h.y > h.x * 0.8 && !tall) {
			// A square one shows a piece of what is sold in a ring over the name.
			letter = letters(p + vec2(0.0, h.y * 0.68), sells, high);
			vec3 strip = stripOf(min(showOf(sells), 5.0));
			vec2 at = p - vec2(0.0, h.y * 0.22);
			float r = h.y * 0.62;
			ware = cutOut((at / r * 0.5 + vec2(sells * 1.37, 0.5)) * strip.z * vec2(0.9, 0.9), strip);
			ware.a *= 1.0 - smoothstep(r * 0.88, r * 0.9 + fPx.y, length(at));
			letter = max(letter, band(length(at), r * 0.92, r, fPx.y));
			ware.a *= step(0.5, showOf(sells));
		}
		fTone = mix(fTone, ware.rgb, ware.a);
		fTone = mix(fTone, ink, max(letter, edge * 0.7));
		fRough = 0.45;
		fGlow = (fTone * (light ? 0.5 : 0.1) + letter * ink * 0.6) * uNight;
	} else if (kind > 13.5) {
		// Leaves, and between them the heads of geraniums.
		vec4 a = texture2D(uGrain, vAt * 0.9 + seed * 0.013);
		vec4 b = texture2D(uGrain, vAt * 2.1 + seed * 0.029);
		// A single leaf or petal brings its own colour; the mass behind them is drawn here.
		bool one = vKind.w > 0.5;
		if (!one) fTone = mix(vec3(0.035, 0.075, 0.018), vec3(0.17, 0.29, 0.07), b.r * 0.6 + a.r * 0.5);
		vec3 bloom = fract(seed * 0.13) < 0.7 ? vec3(0.5, 0.025, 0.02) : vec3(0.55, 0.16, 0.24);
		if (!one) {
			// In spring and autumn fewer heads are out.
			float heads = a.a * 0.45 + b.a * 0.22 + a.r * 0.33 - 0.12 * (1.0 - uBloom);
			fTone = mix(fTone, bloom * (0.55 + 0.7 * b.a), smoothstep(0.49, 0.57, heads));
			fLean = (b.ra - 0.5) * 1.6;
		}
		// Over the winter the boxes hold fir twigs.
		fTone = mix(vec3(0.012, 0.03, 0.016) * (0.6 + 1.1 * b.r), fTone, step(0.01, uBloom));
		fRough = 0.8;
	} else if (kind > 12.5) {
		vec2 p = vAt - vec2(0.42, 0.65);
		float pane = box(p, vec2(0.34, 0.56));
		fTone = mix(fTone, vec3(0.03), pane);
		fGlass = pane;
		fRough = mix(0.5, 0.04, pane);
		// From above one looks past the lamp at a floor and a slope of ceiling, bright on one side.
		float room = 0.45 + 0.75 * smoothstep(-0.6, 0.5, p.y + p.x * (fract(seed * 0.29) - 0.5));
		fGlow = lampOf(fract(seed * 0.13)) * pane * room * uNight * 0.3 * step(fract(seed * 0.71), litShare(false));
	} else {
		float stripe = bars(vAt.x, 0.56, 0.14, fPx.x);
		fTone = mix(fTone, vec3(0.74, 0.7, 0.62), stripe * step(0.5, fract(seed * 0.37)));
	}
}
`;
