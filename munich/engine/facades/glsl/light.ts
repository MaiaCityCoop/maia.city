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
	else if (vKind.x < 15.5) stuff(vKind.x, vKind.y * 255.0);
	else roofing(vKind.x, vKind.y * 255.0);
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

/** Runs once the light is known: shade under ledges, and the street and sky in the panes. */
export const LIGHT = /* glsl */ `
reflectedLight.directDiffuse *= fSun;
reflectedLight.directSpecular *= fSun;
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
	#ifdef ENVMAP_TYPE_CUBE_UV
		sky = getIBLRadiance(way, -way, 0.08);
	#endif
	// The houses across the street, as they would stand there.
	float gap = 15.0;
	vec2 hit = vAt + back.xy / back.z * gap;
	float plot = floor(hit.x / 13.0);
	vec3 other = dice(plot, vKind.y * 255.0, 77.0);
	float roof = max(vSize.y, 9.0) * (0.72 + 0.36 * other.x);
	float blur = max(max(fPx.x, fPx.y) * 3.0, 0.12);
	float tall = clamp((roof - hit.y) / blur + 0.5, 0.0, 1.0);
	vec3 face = mix(vec3(0.64, 0.55, 0.4), vec3(0.62, 0.61, 0.57), other.y);
	vec3 shine = irradiance / PI * 0.8;
	#if NUM_DIR_LIGHTS > 0
		shine += directionalLights[0].color * max(-fSunAt.z, 0.0) / PI * 0.8;
		// The pavement in between, some of it in the sun.
		street = vec3(0.3, 0.29, 0.28) * (irradiance + directionalLights[0].color * uSun.y * (fSunAt.z > 0.0 ? 0.75 : 0.3)) / PI;
	#endif
	float panes = bars(hit.x, 2.8, 0.55, blur) * bars(hit.y - 1.9, 3.5, 0.95, blur);
	vec3 across = face * shine * (1.0 - 0.7 * panes);
	across = mix(across, street, clamp(-hit.y / blur + 0.5, 0.0, 1.0));
	// Two panes with four sides throw back twice what one does.
	float bend = 0.14 + 0.86 * pow(1.0 - clamp(fEye.z, 0.0, 1.0), 3.0);
	vec3 seen = mix(sky, across, tall) * bend;
	reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen, fGlass);
}
`;
