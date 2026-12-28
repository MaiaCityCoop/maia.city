// Where the findings meet three.js: colour, roughness, normal, and light on walls and panes.
export const VERTEX_HEAD = /* glsl */ `
attribute vec2 aAt;
attribute vec4 aSize, aRows, aPane, aKind;
flat varying vec4 vSize, vRows, vPane, vKind;
varying vec2 vAt;
`;
export const VERTEX = /* glsl */ `
vAt = aAt * 0.01 - vec2(0.0, 4.0);
vSize = aSize * vec4(0.01, 0.01, 0.01, 0.001);
vRows = aRows * vec4(1.0, 1.0, 0.01, 0.01);
vPane = aPane * vec4(0.0125, 0.0125, 0.0125, 0.005);
vKind = aKind * vec4(1.0, 1.0 / 255.0, 1.0, 1.0);
`;

/** After dark the lit paving and the shop windows shine back up the walls, strongest low down. */
export const BOUNCE = /* glsl */ `
vec3 bounced() {
	int flags = int(vKind.w + 0.5);
	bool wall = vKind.x < 7.5;
	float busy = !wall ? 0.7 : (flags & 1) != 0 ? 1.0 : (flags & 2) != 0 ? 0.6 : 0.12;
	float high = max(vAt.y, 0.0);
	// The lamps stand well apart: it is brighter here and dimmer there.
	float pools = 0.65 + 0.7 * cityNoise(vCity.xz * 0.055);
	float from = (0.25 + 0.75 * exp(-high / 9.0)) * (1.0 - 0.3 * clamp(fLean.y, -1.2, 1.2));
	return fTone * vec3(1.0, 0.63, 0.35) * uNight * busy * pools * from * fSky * (1.0 - fGlass) * 0.26;
}
`;

export const COLOUR = /* glsl */ `
vec3 fOut = normalize(vUpward);
vec3 fAlong = normalize(vec3(-fOut.z, 0.0, fOut.x) + vec3(1e-5, 0.0, 0.0));
{
	vec3 to = normalize(cameraPosition - vCity);
	fEye = vec3(dot(to, fAlong), to.y, dot(to, fOut));
	fRay = -fEye.xy / max(fEye.z, 0.04);
	fRay += (1.0 - step(1e-4, abs(fRay))) * 2e-4;
	fSunAt = vec3(dot(uSun, fAlong), uSun.y, dot(uSun, fOut));
	fPx = max(vec2(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y)))), 1e-4);
	fTone = pow(diffuseColor.rgb, vec3(2.2));
	if (vKind.x < 7.5) front();
	else if (vKind.x > 23.5) passage(vKind.x, floor(vKind.y * 255.0 + 0.5));
	else if (vKind.x < 15.5) stuff(vKind.x, vKind.y * 255.0);
	else roofing(vKind.x, vKind.y * 255.0);
	if (uNight > 0.0 && vKind.x < 15.5) fGlow += bounced();
	diffuseColor.rgb = fTone;
}
`;
export const ROUGH = 'roughnessFactor = fRough;';
export const GLOW = 'totalEmissiveRadiance += fGlow;';
export const NORMAL = /* glsl */ `
if (dot(fLean, fLean) > 0.0) {
	vec3 steep = cross(fOut, fAlong);
	vec3 bent = normalize(fOut + fAlong * fLean.x + steep * sign(steep.y + 1e-6) * fLean.y);
	normal = normalize((viewMatrix * vec4(bent, 0.0)).xyz);
}
`;

/** The picture puts the warm light of sunny walls where the sky is hidden (render/compose.ts). In a
 * way through a house all sky is, and its light is worked out here: alpha says to leave it alone.
 * So it does for a wall that stands free (roof.ts), and for the underside of a roof. */
export const SHARE = 'gl_FragColor.a = mix(gl_FragColor.a, 1.0, max(max(fInside, fFree), fUnder));';

/** Runs once the light is known: shade under ledges, and the street and sky in the panes. */
export const LIGHT = /* glsl */ `
reflectedLight.directDiffuse *= fSun;
reflectedLight.directSpecular *= fSun;
if (fInside > 0.0) {
	// Under a house there is neither blue above nor brown below: the day that falls in at both ends
	// goes from wall to wall, and floor, foot and vault get alike of it.
	const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
	#ifdef USE_ENVMAP
		float day = dot(getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), LUMA);
	#else
		float day = dot(irradiance, LUMA);
	#endif
	// A mouth sees half of the sky at most, and most of that half is houses.
	vec3 even = BRDF_Lambert(material.diffuseColor) * day * 0.42 * vec3(1.07, 1.0, 0.92);
	reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, even, fInside);
	// What shines on the floor is the wall and the mouth, not the blue overhead.
	vec3 grey = vec3(dot(reflectedLight.indirectSpecular, LUMA)) * 0.4;
	reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, grey, fInside);
}
// Under a roof that stands open on its sides the light comes from the floor: it lies partly in the
// sun, and sees what of the sky the roof leaves free.
float fUnder = vKind.x < 23.5 ? smoothstep(0.7, 0.95, -fOut.y) : 0.0;
if (fUnder > 0.0) {
	#ifdef USE_ENVMAP
		vec3 falls = getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.8;
	#else
		vec3 falls = irradiance * 0.8;
	#endif
	#if NUM_DIR_LIGHTS > 0
		falls += directionalLights[0].color * max(uSun.y, 0.0) * 0.5;
	#endif
	vec3 back = BRDF_Lambert(material.diffuseColor) * falls * vec3(0.36, 0.345, 0.32);
	reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, back, fUnder);
	reflectedLight.indirectSpecular *= 1.0 - 0.7 * fUnder;
}
reflectedLight.indirectDiffuse *= fSky;
reflectedLight.indirectSpecular *= fSky;
if (fGlass > 0.001) {
	// No two panes hang quite alike, and none is quite flat: each mirrors its own piece of street.
	vec2 wave = texture2D(uGrain, vAt * 0.17 + gTip).ga - 0.5;
	vec2 tip = gTip + wave * gWave;
	vec3 back = normalize(vec3(-fEye.xy + tip * 2.0, max(fEye.z, 0.02)));
	vec3 way = fAlong * back.x + vec3(0.0, back.y, 0.0) + fOut * back.z;
	#if NUM_HEMI_LIGHTS > 0
		vec3 above = hemisphereLights[0].skyColor / PI;
		vec3 street = hemisphereLights[0].groundColor / PI;
	#else
		vec3 above = vec3(0.6, 0.75, 1.0) * dot(irradiance, vec3(0.33)) / PI;
		vec3 street = above * 0.4;
	#endif
	vec3 sky = mix(above * 1.25, above * vec3(0.55, 0.68, 0.9), smoothstep(0.05, 0.7, back.y));
	#ifdef USE_ENVMAP
		vec3 seenWay = normalize((viewMatrix * vec4(way, 0.0)).xyz);
		sky = getIBLRadiance(seenWay, seenWay, 0.1);
	#endif
	// The houses across the street, as they would stand there.
	float gap = 15.0;
	vec2 hit = vAt + back.xy / back.z * gap;
	float plot = floor(hit.x / 13.0);
	vec3 other = dice(plot, vKind.y * 255.0, 77.0);
	float roof = max(vSize.y, 9.0) * (0.72 + 0.36 * other.x);
	// Paint is no mirror: it only gives back a soft brightness.
	float blur = max(max(fPx.x, fPx.y) * 3.0, fGlass < 0.3 ? 2.5 : 0.12);
	float tall = clamp((roof - hit.y) / blur + 0.5, 0.0, 1.0);
	vec3 face = mix(vec3(0.64, 0.55, 0.4), vec3(0.62, 0.61, 0.57), other.y);
	vec3 shine = irradiance / PI * 0.8;
	#if NUM_DIR_LIGHTS > 0
		// The sun gets no further down a wall than the roofs before it let it. Houses in the shade
		// still get back what the sunny side of the street throws at them.
		float own = max(vSize.y, 9.0);
		float lit = clamp((hit.y - shadeUp(own, gap, fSunAt)) / max(blur, 0.4) + 0.5, 0.0, 1.0);
		float ours = clamp(1.0 - shadeUp(roof, gap, fSunAt) / own, 0.0, 1.0);
		shine += directionalLights[0].color * (max(-fSunAt.z, 0.0) * 0.8 * lit + max(fSunAt.z, 0.0) * 0.45 * ours) / PI;
		// The pavement in between, some of it in the sun.
		street = vec3(0.3, 0.29, 0.28) * (irradiance + directionalLights[0].color * uSun.y * paved(own, gap, fSunAt)) / PI;
	#endif
	// Its rows are as unlike ours as any neighbour's, over a ground floor of dark shops and piers.
	float x = hit.x - plot * 13.0, low = 3.7 + 0.8 * other.z, bay = 2.3 + 1.1 * other.y;
	float panes = bars(x, bay, 0.42 + 0.2 * other.x, blur) * bars(hit.y - low - 1.8, 3.1 + 0.6 * other.x, 0.85, blur);
	panes *= clamp((hit.y - low) / blur + 0.5, 0.0, 1.0);
	float shops_ = 1.0 - clamp((hit.y - low + 0.7) / blur + 0.5, 0.0, 1.0);
	shops_ *= 1.0 - bars(x, 4.33, 0.3, blur);
	vec3 across = face * shine * (1.0 - 0.55 * panes - 0.55 * shops_ + 0.2 * bars(hit.y - low, 60.0, 0.12, blur));
	across = mix(across, street, clamp(-hit.y / blur + 0.5, 0.0, 1.0));
	// Two panes with four sides throw back twice what one does.
	float bend = 0.19 + 0.81 * pow(1.0 - clamp(fEye.z, 0.0, 1.0), 3.0);
	vec3 seen = mix(sky, across, tall) * bend;
	reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen, fGlass);
}
`;
