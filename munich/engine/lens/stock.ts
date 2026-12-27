// The film in the camera: how long it is exposed, what it does to colours, how black its black is,
// and its grain. Colours are changed as light, before the picture is developed, so nothing clips
// and white stays white; grain comes last, over the finished picture. The step that develops the
// picture (render/develop.ts) reads these pieces. While nobody films, each of them changes nothing.
import {
	DataTexture,
	LinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType,
	Vector3,
	Vector4
} from 'three';
import type { Colour, Taken } from '../../film/lens';
import { grainPicture, GRAINS, shiftAt, UNIT } from './grain';
import { dimming, NOTHING, turn } from './lights';
import { FPS } from './optics';

export const stock = {
	/** Times lighter than the exposure of the hour, and an exposure that is kept (0: none is). */
	uStop: { value: 1 },
	uHeld: { value: 0 },
	uGraded: { value: 0 },
	/** Stops for red, green and blue in what is light and in what is dark. */
	uTintLights: { value: new Vector3() },
	uTintShades: { value: new Vector3() },
	/** Contrast, what the dark swallows, the milk in it, and how colourful. */
	uTone: { value: new Vector4(1, 0, 0, 1) },
	/** The colour that is kept: its direction, how near a colour must be to it, how strong it is. */
	uKeep: { value: new Vector4(1, 0, 2, 1) },
	tGrain: { value: null as DataTexture | null },
	/** Strength, pixels a grain is wide, and the piece of the grain this picture takes. */
	uGrain: { value: new Vector4(0, 1, 0, 0) }
};

/** For the step that develops: `vec3 stock(vec3 light)`, light being exposed already. */
export const STOCK = /* glsl */ `
uniform float uGraded;
uniform vec3 uTintLights, uTintShades;
uniform vec4 uTone, uKeep;
vec3 stock(vec3 c) {
	if (uGraded < 0.5) return c;
	const vec3 EYE = vec3(0.2126, 0.7152, 0.0722);
	float y = max(dot(c, EYE), 1e-6);
	// Stops above and below a middle grey.
	float x = log2(y / 0.18);
	vec3 tinted = c * exp2(mix(uTintShades, uTintLights, smoothstep(-3.0, 2.0, x)));
	c = tinted * (y / max(dot(tinted, EYE), 1e-6));
	vec2 hue = vec2(2.0 * c.r - c.g - c.b, 1.7320508 * (c.g - c.b));
	float like = dot(hue, uKeep.xy) / max(length(hue), 1e-6);
	c = max(y + (c - y) * mix(uTone.w, uKeep.w, smoothstep(uKeep.z - 0.1, uKeep.z + 0.1, like)), 0.0);
	float to = 0.18 * exp2(x * uTone.x);
	// The dark closes softly, and a middle grey stays one.
	to = to * to / (to + uTone.y) * (1.0 + uTone.y / 0.18);
	return c * (to / y) + uTone.z;
}
`;

/** For the last step: `vec3 grained(vec3 shown, vec2 pixel)`. */
export const GRAIN = /* glsl */ `
uniform sampler2D tGrain;
uniform vec4 uGrain;
vec3 grained(vec3 c, vec2 pixel) {
	if (uGrain.x <= 0.0) return c;
	vec2 at = pixel / uGrain.y;
	// Every square takes a piece of its own, so the eye finds nothing that comes again.
	vec2 square = floor(at / ${GRAINS}.0);
	vec2 own = fract(sin(vec2(dot(square, vec2(127.1, 311.7)), dot(square, vec2(269.5, 183.3)))
		+ uGrain.zw) * 43758.5453);
	vec3 n = textureLod(tGrain, at / ${GRAINS}.0 + own + uGrain.zw / ${GRAINS}.0, 0.0).rgb;
	n = (n * 255.0 - 128.0) / ${UNIT}.0;
	// Nothing in black, nothing in white, most in between: there the silver is half used up.
	float y = dot(c, vec3(0.299, 0.587, 0.114));
	return c + n * uGrain.x * pow(clamp(4.0 * y * (1.0 - y), 0.0, 1.0), 0.8);
}
`;

/** Stops per channel of the warmest film there is: lighter in red, darker in blue. */
const WARM = [0.42, 0.02, -0.62] as const;
const tint = (out: Vector3, warm: number) => out.set(...WARM).multiplyScalar(warm);

function dye(colour: Colour | null): void {
	stock.uGraded.value = colour ? 1 : 0;
	if (!colour) return;
	const { lights = 0, shadows = 0, contrast = 1, black = 0, colourful = 1, keeps } = colour;
	tint(stock.uTintLights.value, lights);
	tint(stock.uTintShades.value, shadows);
	stock.uTone.value.set(
		contrast,
		0.022 * Math.max(-black, 0),
		0.02 * Math.max(black, 0),
		colourful
	);
	const hue = ((keeps?.hue ?? 0) * Math.PI) / 180;
	const near = keeps ? Math.cos(((keeps.wide ?? 25) * Math.PI) / 180) : 2;
	stock.uKeep.value.set(Math.cos(hue), Math.sin(hue), near, keeps?.strong ?? 1);
}

function grown(): DataTexture {
	const picture = new DataTexture(grainPicture(), GRAINS, GRAINS, RGBAFormat, UnsignedByteType);
	picture.wrapS = picture.wrapT = RepeatWrapping;
	picture.minFilter = picture.magFilter = LinearFilter;
	picture.needsUpdate = true;
	return picture;
}

/**
 * What the film's camera does in the frame that is drawn next; null while somebody plays. `fine` is
 * how much of the grain is left when one pixel covers several grains: their mean is a calmer one.
 */
export const camera = { now: null as Taken | null, fine: 1 };

/**
 * Tells the city how the next frame is taken; null gives it back to whoever plays. `kept` is the
 * exposure of the second a shot holds, for a shot that holds one.
 */
export function hold(taken: Taken | null, kept = 0): void {
	camera.now = taken;
	turn(taken?.lights ?? NOTHING);
	dimming.uInFocus.value.set(taken?.sharp?.metres ?? 1, taken?.sharp?.far ?? 0);
	dye(taken?.colour ?? null);
	stock.uStop.value = 2 ** (taken?.stops ?? 0);
	stock.uHeld.value = taken ? kept : 0;
	const grain = taken?.colour?.grain ?? 0;
	stock.uGrain.value.x = 0.034 * grain * camera.fine;
	if (!taken || grain <= 0) return;
	stock.tGrain.value ??= grown();
	const [x, y] = shiftAt(Math.floor(taken.second * FPS + 1e-4), taken.seed);
	stock.uGrain.value.z = x;
	stock.uGrain.value.w = y;
}
