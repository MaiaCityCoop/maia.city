// What every shader of the sky reads: one set of values, written once a frame by light.ts and
// clouds.ts, held by reference in each material.
import { Color, Matrix4, type Texture, Vector2, Vector3, Vector4 } from 'three';

export const sky = {
	/** The clear sky as a picture: azimuth across, height up (see skymap.ts). */
	uSkyMap: { value: null as Texture | null },
	uSunDir: { value: new Vector3(0, 1, 0) },
	/** Sun or moon, whichever lights the city, and its light at the clouds' foot and top. */
	uLightDir: { value: new Vector3(0, 1, 0) },
	uLow: { value: new Color() },
	uHigh: { value: new Color() },
	/** Mean radiance of the sky above and of the city below, for the clouds between them. */
	uFill: { value: new Color() },
	uBounce: { value: new Color() },
	/** Light the walls of a street send back, against the light of the open sky (walls.ts). */
	uWalls: { value: new Color(0.12, 0.12, 0.12) },
	/** How bright a white wall is that sees the whole sky and neither sun nor lamp. */
	uWhiteWall: { value: 1 },
	/** Light on level ground over pi: a white sheet's radiance. */
	uLand: { value: new Color() },
	/** What air looks like where no blue sky reaches it, and how much of the sky is shut. */
	uGrey: { value: new Color() },
	uLid: { value: 0 },
	/** Sunlight that shines through fog, before its phase. */
	uShine: { value: new Color() },
	/** Loss per metre: of clear air (times the real one), of fog on the ground, fog's height. */
	uThick: { value: new Vector3(3, 0, 50) },
	uEye: { value: new Vector3() },
	/** Place of a flash in the clouds, and its strength. */
	uFlash: { value: new Vector4() },
	uWhite: { value: 0 },
	uMoonDir: { value: new Vector3(0, -1, 0) },
	uMoonGlow: { value: 0 },
	uNightly: { value: 0 },
	/** How clearly a cloud stands out, 1 by day: at night the lamps outshine it and its rim is gone. */
	uPale: { value: 1 },
	uClock: { value: 0 },
	/** The clouds as seen from the camera, light and what they let through. */
	uCloudView: { value: null as Texture | null },
	uScreen: { value: new Vector2(1, 1) }
};

export const cloud = {
	uCloudMap: { value: null as Texture | null },
	uCloudBlock: { value: null as Texture | null },
	uSlab: { value: new Vector4(1000, 2000, 0, 0) },
	uStuff: { value: new Vector4(0.3, 0.05, 0.3, 0.001) },
	/** Loss towards the light and straight up, everywhere among the clouds (cloudlight.ts). */
	uCloudLight: { value: null as Texture | null },
	uDrift: { value: new Vector2() },
	uRise: { value: 0 },
	/** The share of the sun's light on a cloud that a picture shows. */
	uHeld: { value: 0.46 },
	/** How much rain falls from them, seen from afar. */
	uRain: { value: 0 },
	uCell: { value: 0 },
	uSkin: { value: 22 },
	/** The veils of ice far above: their picture, how much there is of them, and how far they came. */
	uVeil: { value: null as Texture | null },
	uVeils: { value: new Vector4(0, 0, 0, 0) },
	uVeilLight: { value: new Color() },
	uLane: { value: new Vector4() },
	uLaneHigh: { value: 0 }
};

/** Turns a point of the screen into a ray: the inverse of the camera's turn and lens. */
export const view = {
	uRay: { value: new Matrix4() },
	uFar: { value: new Vector2(0.3, 9000) }
};
