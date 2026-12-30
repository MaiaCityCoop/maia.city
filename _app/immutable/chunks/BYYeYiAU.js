import{Rt as e,T as t,at as n,bn as r,bt as i,d as a,ot as o}from"./BEgaXznR.js";import{r as s}from"./D_lzQuKz.js";import{n as c,t as l}from"./ChfsTlsx.js";var u=[`clothes`,`leather`,`bread`,`bottles`,`books`,`jewels`,`flowers`,`room`],d={clothes:`Damenmode,Herrenmode,Trachten,Loden,Strickwaren,Brautmoden,Kindermode,Schneiderei,Mode`,leather:`Schuhe,Taschen,Lederwaren,Hüte & Mützen,Koffer`,bread:`Bäckerei,Konditorei,Brot & Semmeln,Pralinen,Käse`,bottles:`Weinhandlung,Teehaus,Feinkost,Naturkost,Honig,Gewürze,Säfte,Drogerie,Apotheke,Parfümerie`,books:`Buchhandlung,Papeterie,Antiquariat,Spielwaren,Musikalien`,jewels:`Juwelier,Uhren,Goldschmied,Optik,Silberwaren,Porzellan`,flowers:`Blumen,Obst & Gemüse,Gärtnerei`,room:`Café,Wirtshaus,Weinstube,Friseur,Eisdiele`},f=u.flatMap(e=>d[e].split(`,`).map(t=>({show:e,name:t}))),ee=u.map(e=>f.findLastIndex(t=>t.show===e)+1),p=(e,t)=>{let n=e=>f.findIndex(t=>t.name===e);return{from:n(e),count:n(t)-n(e)+1}},m=[p(`Brot & Semmeln`,`Säfte`),p(`Blumen`,`Obst & Gemüse`)];function te(e,t){let[n,r]=m,i=(e+t*5)%(n.count+r.count);return i<n.count?n.from+i:r.from+i-n.count}var h=[{font:`400 # "Didot", "Bodoni MT", "Playfair Display", "Liberation Serif", serif`,size:47,space:7,capitals:!0},{font:`700 # "Helvetica Neue", Arial, "Liberation Sans", sans-serif`,size:45,capitals:!0,space:2},{font:`italic 600 # Georgia, "Bitstream Charter", serif`,size:50},{font:`300 # "Helvetica Neue", "Inter", "Segoe UI", Arial, sans-serif`,size:43,space:11,capitals:!0},{font:`900 # "Arial Black", "Inter", Arial, sans-serif`,size:45,wide:.86},{font:`600 # Rockwell, "Caladea", "Courier New", serif`,size:48,capitals:!0},{font:`500 # "Futura", "Century Gothic", "Carlito", sans-serif`,size:53},{font:`italic 400 # "Snell Roundhand", "Palatino", "FreeSerif", serif`,size:58,space:1},{font:`700 # Georgia, "DejaVu Serif", serif`,size:40,capitals:!0,space:3},{font:`800 # "Inter Display", "Segoe UI", Arial, sans-serif`,size:52,wide:.72,capitals:!0,space:1},{font:`400 # "Copperplate", "Liberation Serif", serif`,size:44,capitals:!0,space:4,wide:1.12}],g=[`Schlosserei`,`Atelier`,`Druckerei`,`Zahnarzt im Hof`];function _(e,t,n,r){return[...f,...g.map(e=>({name:e}))].map(({name:i},a)=>{let o=h[(a*7+Math.floor(a/5))%h.length],s=o.capitals?i.toUpperCase():i;e.save(),e.beginPath(),e.rect(a%t*n,Math.floor(a/t)*r,n,r),e.clip(),e.translate(a%t*n+n/2,Math.floor(a/t)*r+r/2+2),e.font=o.font.replace(`#`,`${o.size}px`),`letterSpacing`in e&&(e.letterSpacing=`${o.space??0}px`),e.textAlign=`center`,e.textBaseline=`middle`,e.fillStyle=`#fff`;let c=e.measureText(s).width*(o.wide??1),l=Math.min(n*.94/c,1);return e.scale((o.wide??1)*l,l),e.fillText(s,(o.space??0)/2,0),e.restore(),c*l/n})}var v=`
flat varying vec4 vSize;
flat varying vec4 vRows;
flat varying vec4 vPane;
flat varying vec4 vKind;
varying vec2 vAt;
uniform sampler2D uGrain, uSigns;
uniform float uHour, uBloom;

 
float fGlass = 0.0, fSun = 1.0, fSky = 1.0, fRough = 0.9;
 
float fFree = 0.0;
vec2 fLean = vec2(0.0);
 
vec2 gTip = vec2(0.0);
 
float gWave = 0.014;
vec3 fGlow = vec3(0.0), fTone = vec3(0.5);
 
vec3 fEye, fSunAt;
vec2 fRay;
 
vec2 fPx;

uvec3 dice3(uvec3 v) {
	v = v * 1664525u + 1013904223u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	v ^= v >> 16u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	return v;
}
 
vec3 dice(float a, float b, float c) {
	uvec3 q = uvec3(ivec3(floor(vec3(a, b, c)) + 512.0));
	return vec3(dice3(q) >> 8u) / 16777216.0;
}
 
float box(vec2 p, vec2 h) {
	vec2 d = clamp((h - abs(p)) / fPx + 0.5, 0.0, 1.0);
	return d.x * d.y;
}
float band(float x, float from, float to, float px) {
	return clamp((x - from) / px + 0.5, 0.0, 1.0) * clamp((to - x) / px + 0.5, 0.0, 1.0);
}
 
float bars(float x, float every, float h, float px) {
	vec2 at = (vec2(x) + vec2(0.5, -0.5) * px) / every + 0.5;
	vec2 n = floor(at);
	vec2 sum = n * 2.0 * h + clamp((at - n - 0.5) * every, -h, h);
	return clamp((sum.x - sum.y) / px, 0.0, 1.0);
}
 
float under(float below, float out_, float px) {
	float drop = out_ * max(fSunAt.y, 0.0) / max(fSunAt.z, 0.06);
	return 1.0 - clamp(below / px + 0.5, 0.0, 1.0) * clamp((drop - below) / (px + 0.02) + 0.5, 0.0, 1.0);
}
`,y=`
const float CROWN = 0.5;

 
void farFront(float u, float v, vec3 plain, float k, bool work, float first) {
	float n = vRows.x, storeys = vRows.y, ground = vRows.z, storey = vRows.w;
	float across = bars(u - vSize.z - vSize.w * 0.5, vSize.w, vPane.x, fPx.x)
		* band(u, vSize.z, vSize.z + n * vSize.w, fPx.x);
	float from = first < 0.5 ? ground : ground + (first - 1.0) * storey;
	float up = bars(v - ground - vPane.z - vPane.y, storey, vPane.y, fPx.y)
		* band(v, from, ground + storeys * storey, fPx.y);
	if (first < 0.5) up = max(up, band(v, vPane.z, vPane.z + 2.0 * vPane.y, fPx.y));
	float on = across * up * step(0.5, n);
	bool glazed = vKind.x > 3.5 && vKind.x < 4.5;
	fTone = mix(fTone, mix(plain, vec3(0.13, 0.13, 0.125), on), k);
	fGlass = mix(fGlass, on * (glazed ? 0.95 : 0.7), k);
	fRough = mix(fRough, mix(0.9, 0.3, on), k);
	fSun = mix(fSun, 1.0 - 0.55 * on, k);
	fSky = mix(fSky, 1.0 - 0.25 * on, k);
	fLean *= 1.0 - k;
	
	float share = litShare(work);
	vec2 cell = vec2(floor((u - vSize.z) / vSize.w), v < ground ? 0.0 : storeyAt(v - ground));
	float one = step(roomOf(vKind.y * 255.0, cell.x, cell.y).z, share);
	float many = smoothstep(0.35, 1.0, max(fPx.x / vSize.w, fPx.y / storey));
	fGlow = mix(fGlow, vec3(1.0, 0.62, 0.3) * on * mix(one, share, many) * uNight * 0.75, k);
}

 
vec3 joinery(float kind) {
	if (kind > 2.5 && kind < 4.5) return vec3(0.09, 0.095, 0.1);
	float j = gJoin.x * (kind < 1.5 ? 1.0 : 1.4);
	if (j < 0.13) return vec3(0.12, 0.068, 0.036);
	if (j < 0.26) return vec3(0.045, 0.1, 0.085);
	if (j < 0.34) return vec3(0.1, 0.105, 0.11);
	return mix(vec3(0.72, 0.71, 0.67), vec3(0.6, 0.56, 0.47), step(0.8, j));
}

void windows(float u, float v, float seed, vec3 house, bool street, bool shop, bool work) {
	float kind = vKind.x;
	float n = vRows.x, storeys = vRows.y, ground = vRows.z;
	float c = clamp(floor((u - vSize.z) / vSize.w), 0.0, n - 1.0);
	vec2 own = columnAt(c);
	gPair = sign(own.x);
	bool stairs = abs(c - gStairs) < 0.5;
	
	if (stairs && v > ground && (v -= 0.5 * gRise.y) < ground) return;
	float k = v < ground ? 0.0 : storeyAt(v - ground);
	if (k > storeys + 0.5 || k < vKind.z - 0.5 || (k < 0.5 && shop) || (stairs && k > storeys - 0.5)) return;
	float base = k < 0.5 ? 0.0 : ground + floorAt(k);
	float high = k < 0.5 ? ground : k < 1.5 ? gRise.x : k > storeys - 0.5 ? gRise.z : gRise.y;
	float tall = k > storeys - 0.5 ? gCrown : k > 0.5 && k < 1.5 && storeys > 2.5 ? high / gRise.y : 1.0;
	vec2 h = vec2(own.y, min(vPane.y * tall, (high - vPane.z - 0.3) * 0.5));
	vec2 p = vec2(u - vSize.z - (c + 0.5) * vSize.w - own.x, v - base - vPane.z - h.y);
	if (stairs && k > 0.5) {
		p.y += h.y - vPane.y;
		h.y = vPane.y * 0.72;
	}
	vec3 d = roomOf(seed, c, k);
	bool entry = k < 0.5 && street && abs(c - floor(house.x * n)) < 0.5 && kind < 3.5;
	if (entry) {
		door(vec2(p.x, v), vec2(0.72 + d.x * 0.2, min(ground - 0.9, 3.1) * 0.5), d, house);
		return;
	}
	float arch = (kind > 5.5 && kind < 6.5) || (kind > 4.5 && kind < 5.5) || (kind < 0.5 && k < 0.5)
		? 1.0 : 0.0;
	if (arch > 0.5) {
		float r = hole(p, h + (kind > 5.5 ? 0.34 : 0.15), arch);
		fTone = mix(fTone, gTrim, r * 0.8);
		ledge(p.y, -h.y - 0.1, 0.1, 0.1, gTrim * 0.94, band(abs(p.x), -1.0, h.x + 0.2, fPx.x) * step(p.y, 0.0));
	} else if (kind < 2.5) {
		surround(p, h, k < 0.5 ? 2.0 : kind, k, c, house);
		if (k > 0.5 && !stairs) shutters(p, h);
	}
	vec3 frame = joinery(kind);
	float style = kind < 1.5 ? (gJoin.z < 0.7 ? 0.0 : 1.0) : kind < 2.5 || kind > 6.5 ? (gJoin.z < 0.28 ? 2.0 : 1.0) : 2.0;
	vec4 size = vec4(vSize.w * 0.5, -h.y - vPane.z, high - vPane.z - h.y - 0.3, 4.6);
	window(p, h, vPane.w, arch, style, frame, size, d, work);
	if (kind > 5.5 && kind < 6.5) {
		
		float on = hole(p + fRay * vPane.w, h, 1.0) * hole(p, h, 1.0);
		vec2 q = p + fRay * vPane.w;
		float lead = max(bars(q.x, 0.24, 0.012, fPx.x), bars(q.y, 0.34, 0.012, fPx.y));
		fTone = mix(fTone, mix(vec3(0.03, 0.04, 0.05), vec3(0.01), lead), on);
		fGlow *= 1.0 - on;
		fGlass = mix(fGlass, 0.45, on);
	}
}

 
void pillars(float u, float v) {
	float ground = vRows.z, top = ground + vRows.y * vRows.w - 0.3, from = ground + 0.12;
	float c = floor((u - vSize.z) / vSize.w + 0.5), x = u - vSize.z - c * vSize.w;
	if (c < -0.5 || c > vRows.x + 0.5 || !pillarAt(c)) return;
	float on = band(v, from, top, fPx.y);
	float flat_ = band(abs(x), -1.0, 0.2, fPx.x) * on;
	fTone = mix(fTone, gTrim, flat_);
	fLean *= 1.0 - flat_;
	fLean.x += sign(x) * band(abs(x), 0.17, 0.2, fPx.x) * on * 0.9 * (1.0 - smoothstep(0.02, 0.06, fPx.x));
	
	float dark = band(-x * sign(fSunAt.x), 0.2, 0.2 + 0.07 * min(abs(fSunAt.x) / max(fSunAt.z, 0.2), 2.0), fPx.x);
	fSun *= 1.0 - 0.8 * dark * on * step(0.0, fSunAt.z);
	
	float ends = band(v, top - 0.2, top, fPx.y) + band(v, from, from + 0.18, fPx.y);
	fTone = mix(fTone, gTrim * 1.05, band(abs(x), -1.0, 0.25, fPx.x) * ends);
}

 
void relieved(float u, float v, vec3 house) {
	float ground = vRows.z;
	float fine = 1.0 - smoothstep(0.02, 0.06, fPx.y);
	if (house.z > 0.28 && house.z < 0.6) {
		float t = fract((v - ground) / 0.44) * 0.44;
		float on = band(v, ground, ground + gRise.x - 0.35, fPx.y);
		float cut = band(t, -1.0, 0.035, fPx.y) * on;
		fTone *= 1.0 - 0.42 * cut;
		fLean.y += fine * on * (band(t, 0.035, 0.06, fPx.y) * -0.9 + band(t, 0.405, 0.44, fPx.y) * 0.9);
	}
	if (vKind.x < 0.5 && house.x > 0.2 && house.x < 0.82) pillars(u, v);
}

 
void plinth(float u, float v, vec3 house) {
	float top = 0.5 + 0.4 * house.z;
	float on = band(v, -9.0, top, fPx.y);
	fTone = mix(fTone, vec3(0.36, 0.34, 0.3) * (0.92 + 0.16 * texture2D(uGrain, vAt * 0.7).a), on);
	fTone *= 1.0 - 0.3 * on * bars(u, 1.2, 0.01, fPx.x);
	ledge(v, top - 0.07, 0.07, 0.04, vec3(0.4, 0.38, 0.34), 1.0);
}

void ornament(float u, float v, float seed, vec3 house, bool shop) {
	float kind = vKind.x;
	float storeys = vRows.y, ground = vRows.z, storey = vRows.w, len = vSize.x, high = vSize.y;
	if (kind < 0.5) {
		if (v < ground && !shop) joints(u, v, 1.05, 0.42, 0.34);
		
		float end = min(u, len - u);
		float long_ = mod(floor(v / 0.36), 2.0) < 0.5 ? 0.62 : 0.42;
		if (house.x < 0.2 && len > 6.0 && v > ground) {
			float on = band(end, -1.0, long_, fPx.x);
			fTone = mix(fTone, gTrim * 0.97, on);
			fTone *= 1.0 - 0.25 * on * bars(v, 0.36, 0.013, fPx.y);
		}
	}
	if (kind < 1.5 && storeys > 1.5) relieved(u, v, house);
	if (kind < 1.5 && storeys > 0.5) {
		ledge(v, ground - 0.14, 0.2, 0.13, gTrim, 1.0);
		if (kind < 0.5) {
			
			float sills = ground + floorAt(storeyAt(v - ground - vPane.z + 1.2)) + vPane.z - 0.13;
			float floors = ground + floorAt(storeyAt(v - ground + 1.2)) - 0.1;
			if (house.x > 0.45) ledge(v, sills, 0.11, 0.07, gTrim, step(ground, v));
			if (house.y > 0.25) ledge(v, floors, 0.29, 0.18, gTrim, step(ground + 0.5, floors));
		}
	} else if (kind < 2.5 && storeys > 0.5 && house.y > 0.55)
		ledge(v, ground - 0.1, 0.09, 0.05, mix(fTone, gTrim, 0.6), 1.0);
	if (kind < 2.5 && !shop) plinth(u, v, house);
	if (kind < 2.5 && high > 6.0) ledge(v, high - 0.4, 0.4, 0.1, mix(fTone, gTrim, 0.7), 1.0);
}

void front() {
	float u = vAt.x, v = vAt.y;
	float kind = vKind.x, seed = floor(vKind.y * 255.0 + 0.5);
	int flags = int(vKind.w + 0.5);
	bool shop = (flags & 1) != 0 && v < vRows.z;
	vec4 number_ = vec4(0.0);
	bool street = (flags & 2) != 0, work = (flags & 4) != 0 || (kind > 2.5 && kind < 4.5);
	vec3 house = dice(seed, 1.0, 5.0);
	vec3 plain = fTone;
	rhythm(seed);
	
	gTrim = kind < 0.5 && gJoin.z < 0.62 ? fTone * 1.06 + 0.01
		: house.z < 0.7 ? mix(fTone, vec3(0.72, 0.68, 0.6), 0.62) : fTone * 0.8;
	float blur = max(fPx.x / (vSize.w * 0.3), fPx.y / (vRows.w * 0.3));
	float k = smoothstep(0.55, 1.25, blur);
	weather(u, v, vSize.y, house);
	plain = fTone;
	if (k < 1.0) {
		if (kind > 4.5 && kind < 5.5) bricks(u, v);
		else if (kind > 5.5 && kind < 6.5) joints(u, v, 1.15, 0.52, 0.22);
		else if (kind > 2.5 && kind < 3.5) {
			joints(u - vSize.z, v - vRows.z, vSize.w * 0.5, vRows.w * 0.5, 0.3);
		} else if (kind > 3.5 && kind < 4.5) {
			float slab = band(mod(v - vRows.z, vRows.w), -1.0, vPane.z - 0.05, fPx.y);
			fGlass = 0.5 * slab;
			fRough = 0.2;
		}
		ornament(u, v, seed, house, shop);
		if (vRows.x > 0.5) windows(u, v, seed, house, street, shop, work);
		if (vSize.x > 7.0 && kind < 2.5 && !shop) pipe(u, house);
	}
	if (street && k < 0.5 && kind < 5.5 && (flags & 16) == 0) {
		
		float by = shop && gateWide() > 0.0 ? 1.2 + 0.87 : 0.3;
		vec2 p = vec2(house.y < 0.5 && by > 1.0 ? u - by : u - vSize.x + by, v - (by > 1.0 ? 2.05 : 2.45));
		float on = box(p, vec2(0.14, 0.11)) * step(4.0, vSize.x);
		float which = floor(fract(house.y * 7.3 + house.x * 3.1) * 15.99);
		vec4 plate = paper(p + vec2(0.15 - 0.3 * mod(which, 2.0), 0.15 - 0.3 * mod(floor(which / 2.0), 2.0)), 12.0 + floor(which / 4.0), 0.6);
		number_ = vec4(plate.rgb, on * plate.a);
	}
	if (k > 0.0) farFront(u, v, plain, k, work, vKind.z);
	if (shop) {
		if (k < 1.0) {
			fTone = plain;
			if (kind < 0.5) joints(u, v, 1.05, 0.42, 0.34);
			if (kind < 2.5) plinth(u, v, house);
			shops(u, v, vSize.x, vRows.z, seed, house);
		}
		if (k > 0.0) shopsFar(v, vRows.z, k, plain);
	}
	fTone = mix(fTone, number_.rgb, number_.a);
	fRough = mix(fRough, 0.25, number_.a);
}
`,ne=`
vAt = aAt * 0.01 - vec2(0.0, 4.0);
vSize = aSize * vec4(0.01, 0.01, 0.01, 0.001);
vRows = aRows * vec4(1.0, 1.0, 0.01, 0.01);
vPane = aPane * vec4(0.0125, 0.0125, 0.0125, 0.005);
vKind = aKind * vec4(1.0, 1.0 / 255.0, 1.0, 1.0);
`,re=`
vec3 bounced() {
	int flags = int(vKind.w + 0.5);
	bool wall = vKind.x < 7.5;
	float busy = !wall ? 0.7 : (flags & 1) != 0 ? 1.0 : (flags & 2) != 0 ? 0.6 : 0.12;
	float high = max(vAt.y, 0.0);
	
	float pools = 0.65 + 0.7 * cityNoise(vCity.xz * 0.055);
	float from = (0.25 + 0.75 * exp(-high / 9.0)) * (1.0 - 0.3 * clamp(fLean.y, -1.2, 1.2));
	return fTone * vec3(1.0, 0.63, 0.35) * uNight * busy * pools * from * fSky * (1.0 - fGlass) * 0.26;
}
`,ie=`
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
`,ae=`roughnessFactor = fRough;`,oe=`totalEmissiveRadiance += fGlow;`,se=`
if (dot(fLean, fLean) > 0.0) {
	vec3 steep = cross(fOut, fAlong);
	vec3 bent = normalize(fOut + fAlong * fLean.x + steep * sign(steep.y + 1e-6) * fLean.y);
	normal = normalize((viewMatrix * vec4(bent, 0.0)).xyz);
}
`,ce=`gl_FragColor.a = mix(gl_FragColor.a, 1.0, max(max(fInside, fFree), fUnder));`,le=`
reflectedLight.directDiffuse *= fSun;
reflectedLight.directSpecular *= fSun;
if (fInside > 0.0) {
	
	
	const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
	#ifdef USE_ENVMAP
		float day = dot(getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), LUMA);
	#else
		float day = dot(irradiance, LUMA);
	#endif
	
	vec3 even = BRDF_Lambert(material.diffuseColor) * day * 0.42 * vec3(1.07, 1.0, 0.92);
	reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, even, fInside);
	
	vec3 grey = vec3(dot(reflectedLight.indirectSpecular, LUMA)) * 0.4;
	reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, grey, fInside);
}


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
	
	float gap = 15.0;
	vec2 hit = vAt + back.xy / back.z * gap;
	float plot = floor(hit.x / 13.0);
	vec3 other = dice(plot, vKind.y * 255.0, 77.0);
	float roof = max(vSize.y, 9.0) * (0.72 + 0.36 * other.x);
	
	float blur = max(max(fPx.x, fPx.y) * 3.0, fGlass < 0.3 ? 2.5 : 0.12);
	float tall = clamp((roof - hit.y) / blur + 0.5, 0.0, 1.0);
	vec3 face = mix(vec3(0.64, 0.55, 0.4), vec3(0.62, 0.61, 0.57), other.y);
	vec3 shine = irradiance / PI * 0.8;
	#if NUM_DIR_LIGHTS > 0
		
		
		float own = max(vSize.y, 9.0);
		float lit = clamp((hit.y - shadeUp(own, gap, fSunAt)) / max(blur, 0.4) + 0.5, 0.0, 1.0);
		float ours = clamp(1.0 - shadeUp(roof, gap, fSunAt) / own, 0.0, 1.0);
		shine += directionalLights[0].color * (max(-fSunAt.z, 0.0) * 0.8 * lit + max(fSunAt.z, 0.0) * 0.45 * ours) / PI;
		
		street = vec3(0.3, 0.29, 0.28) * (irradiance + directionalLights[0].color * uSun.y * paved(own, gap, fSunAt)) / PI;
	#endif
	
	float x = hit.x - plot * 13.0, low = 3.7 + 0.8 * other.z, bay = 2.3 + 1.1 * other.y;
	float panes = bars(x, bay, 0.42 + 0.2 * other.x, blur) * bars(hit.y - low - 1.8, 3.1 + 0.6 * other.x, 0.85, blur);
	panes *= clamp((hit.y - low) / blur + 0.5, 0.0, 1.0);
	float shops_ = 1.0 - clamp((hit.y - low + 0.7) / blur + 0.5, 0.0, 1.0);
	shops_ *= 1.0 - bars(x, 4.33, 0.3, blur);
	vec3 across = face * shine * (1.0 - 0.55 * panes - 0.55 * shops_ + 0.2 * bars(hit.y - low, 60.0, 0.12, blur));
	across = mix(across, street, clamp(-hit.y / blur + 0.5, 0.0, 1.0));
	
	float bend = 0.19 + 0.81 * pow(1.0 - clamp(fEye.z, 0.0, 1.0), 3.0);
	vec3 seen = mix(sky, across, tall) * bend;
	reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen, fGlass);
}
`,ue=`
 
float fCover = 0.0;
 
float fInside = 0.0;
 
vec3 passWay() {
	vec2 d = vPane.xy / 1.5 - 1.0;
	return vec3(d.x, 0.0, d.y) / max(length(d), 0.01);
}

 
void sheltered(vec3 p, float seed) {
	float len = vRows.y * 0.1, high = vRows.z, wide = vRows.w;
	vec3 way = passWay(), right = vec3(-way.z, 0.0, way.x);
	vec3 n = vec3(dot(vUpward, way), dot(vUpward, right), vUpward.y);
	vec2 far = max(vec2(p.x, len - p.x), 0.0);
	float mouth = wide * high;
	
	vec2 open = mouth / (mouth + 1.15 * far * far) * (0.62 + vec2(-0.4, 0.4) * n.x);
	float nearest = min(far.x, far.y);
	
	fSky *= clamp((open.x + open.y) * 1.35, 0.0, 1.0) * 0.86 + 0.17;
	
	vec3 sun = vec3(dot(uSun, way), dot(uSun, right), uSun.y);
	float run = (sun.x < 0.0 ? p.x : len - p.x) / max(abs(sun.x), 1e-3);
	vec2 at = vec2(p.y, p.z) + sun.yz * run;
	float soft = 0.015 + 0.02 * run;
	float top = high - (vKind.w > 1.5 ? 0.24 * wide * (1.0 - sqrt(max(1.0 - pow(at.x * 2.0 / wide, 2.0), 0.0))) : 0.0);
	fSun *= smoothstep(-soft, soft, wide * 0.5 - 0.05 - abs(at.x)) * smoothstep(-soft, soft, top - 0.05 - at.y);
	fInside = smoothstep(-0.2, 0.8, nearest);
	fCover = smoothstep(0.1, 1.3 + 0.8 * cityNoise(vCity.xz * 1.7), nearest);
	
	float many = len > 11.0 ? 2.0 : 1.0;
	float lamp = len * (many < 1.5 ? 0.5 : p.x < len * 0.5 ? 0.28 : 0.72);
	vec3 to = vec3(lamp - p.x, -p.y, high - 0.42 - p.z);
	float r2 = dot(to, to);
	float lit = max(dot(to, n) / sqrt(r2 + 0.01), 0.0) / (r2 + 1.9) + 0.05 / (1.0 + 0.05 * r2);
	vec3 warm = fract(seed * 0.379) < 0.7 ? vec3(1.0, 0.76, 0.5) : vec3(0.88, 0.96, 1.0);
	
	fGlow += fTone * warm * lit * 2.7 * max(smoothstep(0.15, 0.7, uNight), len > 9.0 ? 0.012 : 0.0);
}

 
void leanFloor(vec2 slope) {
	vec3 way = passWay();
	vec3 to = way * slope.x + vec3(-way.z, 0.0, way.x) * slope.y;
	fLean += vec2(to.x, -to.z);
}

 
void cobbles(vec2 q, vec2 size, float wear) {
	float row = floor(q.x / size.x);
	vec2 cell = vec2(row, floor(q.y / size.y + 0.5 * mod(row, 2.0) + 0.17 * sin(row * 5.1)));
	vec2 in_ = vec2(q.x / size.x - row, fract(q.y / size.y + 0.5 * mod(row, 2.0) + 0.17 * sin(row * 5.1))) - 0.5;
	vec3 d = dice(cell.x, cell.y, 41.0);
	float px = max(fPx.x, fPx.y) / min(size.x, size.y);
	float fine = 1.0 - smoothstep(0.12, 0.5, px);
	in_ += (d.yz - 0.5) * 0.08;
	vec2 e = abs(in_) + (d.zx - 0.5) * 0.05;
	float edge = max(e.x, e.y);
	float joint = smoothstep(0.4 - px, 0.47 + px, edge);
	vec4 g = texture2D(uGrain, q * 1.9 + d.xy);
	vec3 stone = mix(vec3(0.2, 0.196, 0.188), vec3(0.29, 0.275, 0.25), d.x) * (0.82 + 0.36 * g.r);
	stone *= mix(1.0, 0.86 + 0.3 * d.z, fine);
	fTone = mix(stone, vec3(0.1, 0.092, 0.08), joint * 0.8);
	leanFloor(in_ * smoothstep(0.2, 0.5, abs(in_)) * 1.5 * wear * fine);
	fSky *= 1.0 - 0.3 * joint * fine;
	fRough = mix(0.62, 0.92, max(joint, g.a * 0.6));
}

void passFloor(float seed) {
	vec2 q = vec2(vAt.x, vAt.y - 10.0);
	float wide = vRows.w, side = abs(q.y);
	vec3 d = dice(seed, 7.0, 3.0);
	vec4 far = texture2D(uGrain, q * 0.13 + d.xy);
	if (vKind.z > 1.5) {
		
		vec4 g = texture2D(uGrain, q * 2.3);
		fTone = vec3(0.115, 0.115, 0.118) * (0.8 + 0.3 * g.r + 0.2 * far.g);
		fRough = 0.9;
	} else if (vKind.z > 0.5) {
		
		vec2 s = q / vec2(0.5, 0.5);
		vec3 e = dice(floor(s.x), floor(s.y), 43.0);
		fTone = vec3(0.3, 0.29, 0.265) * (0.86 + 0.2 * e.x + 0.12 * texture2D(uGrain, q * 1.7).r);
		fTone *= 1.0 - 0.45 * max(bars(q.x, 0.5, 0.006, fPx.x), bars(q.y, 0.5, 0.006, fPx.y));
		fRough = 0.6 + 0.25 * e.y;
	} else {
		float track = band(abs(side - 0.72), -1.0, 0.2, max(fPx.x, fPx.y));
		cobbles(q, vec2(0.15, 0.17), 1.0);
		if (track > 0.0) {
			
			float slab = floor(q.x / 1.15 + (q.y > 0.0 ? 0.4 : 0.0));
			vec3 e = dice(slab, q.y > 0.0 ? 1.0 : 2.0, 47.0);
			vec3 stone = vec3(0.25, 0.24, 0.22) * (0.86 + 0.22 * e.x + 0.18 * texture2D(uGrain, q * 1.3 + e.xy).r);
			stone *= 1.0 - 0.16 * smoothstep(0.2, 0.0, abs(side - 0.72));
			stone *= 1.0 - 0.6 * bars(q.x + (q.y > 0.0 ? 0.46 : 0.0), 1.15, 0.008, fPx.x);
			fTone = mix(fTone, stone, track);
			fLean *= 1.0 - track;
			fRough = mix(fRough, 0.5, track);
		}
	}
	
	float edge = smoothstep(0.38, 0.0, wide * 0.5 - side);
	fTone = mix(fTone, vec3(0.12, 0.108, 0.09), edge * (0.2 + 0.4 * far.a));
	fTone *= 1.0 - 0.3 * smoothstep(0.55, 0.8, far.g) * (1.0 - edge);
	fSky *= 1.0 - 0.22 * smoothstep(0.3, 0.0, wide * 0.5 - side);
	sheltered(vec3(q, 0.0), seed);
}

 
void passSide(float seed) {
	float t = vAt.x, v = vAt.y, wide = vRows.w;
	vec3 way = passWay();
	float s = dot(vUpward, vec3(-way.z, 0.0, way.x)) > 0.0 ? -1.0 : 1.0;
	vec3 d = dice(seed, 9.0, 3.0), e = dice(seed, 10.0, 4.0);
	float belt = 1.28 + 0.24 * d.y;
	vec4 near = texture2D(uGrain, vec2(t, v) * 0.61 + d.xy);
	vec4 far = texture2D(uGrain, vec2(t, v) * 0.11 + d.yz + s * 0.3);
	vec4 run = texture2D(uGrain, vec2(t * 0.21, v * 0.05) + d.zx);
	vec3 wash = fTone;
	fTone = wash * (0.86 + 0.16 * far.g + 0.1 * near.a);
	fTone *= 1.0 - vec3(0.055, 0.065, 0.08) * smoothstep(0.52, 0.85, run.b);
	
	float bare_ = smoothstep(0.7, 0.74, far.g * 0.6 + near.a * 0.25 + 0.2 * smoothstep(1.9, belt, v));
	fTone = mix(fTone, vec3(0.3, 0.25, 0.19) * (0.8 + 0.4 * near.r), bare_ * 0.5);
	fLean = (near.ga - 0.5) * 0.06;
	fRough = 0.92;
	bool tiled = vKind.z > 0.5;
	float low = band(v, -9.0, belt, fPx.y);
	if (tiled) {
		vec2 size = vec2(0.152, 0.152);
		vec2 cell = floor(vec2(t, v) / size);
		vec3 h = dice(cell.x, cell.y, 51.0);
		vec3 glaze = d.z < 0.3 ? vec3(0.5, 0.47, 0.39) : d.z < 0.55 ? vec3(0.14, 0.26, 0.2) : d.z < 0.8 ? vec3(0.42, 0.4, 0.36) : vec3(0.26, 0.12, 0.07);
		
		if (cell.y > belt / size.y - 2.6 && cell.y < belt / size.y - 1.6) glaze *= vec3(0.36, 0.42, 0.4);
		float mortar = max(bars(t, size.x, 0.0022, fPx.x), bars(v, size.y, 0.0022, fPx.y));
		vec3 tone = mix(glaze * (0.86 + 0.24 * h.x), vec3(0.2, 0.19, 0.17), mortar);
		fTone = mix(fTone, tone, low);
		fRough = mix(fRough, mix(0.16, 0.8, mortar), low);
		fLean = mix(fLean, (h.yz - 0.5) * 0.035, low);
	} else {
		vec3 oil = d.z < 0.24 ? vec3(0.33, 0.26, 0.13) : d.z < 0.42 ? vec3(0.18, 0.25, 0.19) : d.z < 0.62 ? vec3(0.27, 0.28, 0.27)
			: d.z < 0.76 ? vec3(0.23, 0.09, 0.06) : d.z < 0.9 ? vec3(0.4, 0.36, 0.27) : vec3(0.17, 0.2, 0.24);
		oil *= 0.9 + 0.2 * far.g;
		fTone = mix(fTone, oil, low);
		fRough = mix(fRough, 0.42 + 0.2 * near.a, low);
		fTone = mix(fTone, oil * 0.45, band(v, belt - 0.012, belt + 0.012, fPx.y));
	}
	
	vec4 rub = texture2D(uGrain, vec2(t * 0.021 + e.x, v * 1.1 + e.y));
	vec4 bit = texture2D(uGrain, vec2(t * 0.17, v * 3.7) + e.yz);
	float at = exp(-pow((v - 0.98) / 0.1, 2.0)) + 0.8 * exp(-pow((v - 0.55) / 0.13, 2.0));
	float worn = smoothstep(0.62, 0.8, rub.g * 0.7 + bit.r * 0.3 + at * 0.2) * smoothstep(0.1, 0.5, at);
	fTone = mix(fTone, tiled ? fTone * 0.6 : vec3(0.4, 0.37, 0.32), worn * 0.32);
	float black = smoothstep(0.6, 0.72, bit.a * 0.5 + rub.a * 0.5 + at * 0.09) * smoothstep(0.25, 0.7, at);
	fTone = mix(fTone, vec3(0.05), black * 0.3);
	
	float damp = 1.0 - smoothstep(0.03, 0.12 + 0.55 * far.a * near.a, v);
	fTone *= mix(vec3(1.0), vec3(0.55, 0.52, 0.48), damp);
	fSky *= 0.8 + 0.2 * smoothstep(0.0, 0.5, v);
	fSky *= 0.75 + 0.25 * smoothstep(0.0, 0.55, vRows.z - v);
	sheltered(vec3(t, s * wide * 0.5, v), seed);
}

 
void passOver(float seed) {
	vec2 q = vec2(vAt.x, vAt.y - 10.0);
	float high = vRows.z, wide = vRows.w;
	vec4 near = texture2D(uGrain, q * 0.57);
	vec4 far = texture2D(uGrain, q * vec2(0.07, 0.17) + seed * 0.013);
	fTone *= 0.8 + 0.2 * far.g + 0.1 * near.a;
	fTone *= 1.0 - 0.3 * smoothstep(0.5, 0.85, far.a) - 0.25 * smoothstep(0.62, 0.9, far.b);
	fLean = (near.ga - 0.5) * 0.08;
	if (vKind.z > 0.5) {
		float x = fract(q.x / 1.3) - 0.5;
		fSky *= 1.0 - 0.35 * smoothstep(0.36, 0.5, abs(x));
		fTone *= 1.0 - 0.18 * bars(q.x, 0.13, 0.004, fPx.x);
	}
	fSky *= 0.72;
	float up = vKind.w > 1.5 ? 0.24 * wide * (1.0 - sqrt(max(1.0 - pow(q.y * 2.0 / wide, 2.0), 0.0))) : 0.0;
	sheltered(vec3(q, high - up), seed);
}

 
void passStone(float seed) {
	vec4 g = texture2D(uGrain, vAt * 1.7 + seed * 0.017), far = texture2D(uGrain, vAt * 0.19 + seed * 0.013);
	fTone *= 0.84 + 0.2 * g.r + 0.14 * far.g;
	if (vKind.z > 0.5) {
		float every = 0.42;
		fTone *= 1.0 - 0.45 * bars(vAt.x, every, 0.006, fPx.x);
		fTone *= 0.93 + 0.14 * dice(floor(vAt.x / every + 0.5), seed, 7.0).x;
	}
	fLean = (g.ga - 0.5) * 0.12;
	fRough = 0.8;
}

 
void passWood(float seed) {
	vec2 q = vAt;
	float board = floor(q.x / 0.135);
	vec3 d = dice(board, seed, 61.0);
	vec4 grain_ = texture2D(uGrain, vec2(q.x * 3.7 + d.x, q.y * 0.21 + d.y));
	vec4 far = texture2D(uGrain, q * 0.4 + d.zx);
	fTone *= 0.72 + 0.3 * grain_.r + 0.2 * d.z + 0.16 * far.a;
	fTone *= 1.0 - 0.5 * bars(q.x, 0.135, 0.004, fPx.x) * step(0.5, vKind.z);
	fTone = mix(fTone, vec3(0.13, 0.12, 0.105), 0.45 * (1.0 - smoothstep(0.02, 0.5, q.y)));
	fLean = vec2(grain_.r - 0.5, 0.0) * 0.14;
	fRough = 0.55 + 0.2 * far.a;
}

 
void passPlate(float seed) {
	vec2 p = (vAt - vSize.xy * 0.5) * vec2(-1.0, 1.0), h = vSize.xy * 0.5;
	float what = vKind.z, which = floor(vSize.z * 10.0 + 0.5);
	fRough = 0.35;
	if (what < 0.5) {
		
		fTone = vec3(0.3, 0.2, 0.11) * (0.8 + 0.4 * texture2D(uGrain, vAt * 3.0).r);
		vec2 cell = floor((vAt - 0.06) / vec2(0.27, 0.34));
		vec3 d = dice(cell.x, cell.y, seed);
		vec2 q = (fract((vAt - 0.06) / vec2(0.27, 0.34)) - 0.5) * vec2(0.27, 0.34) + (d.yz - 0.5) * 0.03;
		float c = cos((d.y - 0.5) * 0.14), s = sin((d.y - 0.5) * 0.14);
		q = mat2(c, s, -s, c) * q;
		vec4 sheet = paper(q * vec2(-1.0, 1.0), floor(d.x * 11.99), 0.29);
		if (d.z < 0.86) fTone = mix(fTone, sheet.rgb, sheet.a);
		fTone = mix(vec3(0.12), fTone, box(p, h - 0.025));
		fRough = 0.2;
	} else if (what < 1.5) {
		
		float edge = 1.0 - box(p, h - 0.018);
		bool light = dot(fTone, vec3(0.33)) > 0.25;
		vec3 ink = light ? vec3(0.03, 0.03, 0.05) : vec3(0.82, 0.8, 0.72);
		float high = min(h.y * 1.35, h.x * 1.84 / max(nameWide(which) * 8.0, 0.5));
		fTone = mix(fTone, ink, max(letters(p, which, high), edge * 0.6));
	} else if (what < 2.5) {
		
		vec4 plate = paper(p + vec2(0.15 - 0.3 * mod(which, 2.0), 0.15 - 0.3 * mod(floor(which / 2.0), 2.0)), 12.0 + floor(which / 4.0), 0.6);
		fTone = mix(fTone, plate.rgb, plate.a);
		fRough = 0.22;
	} else if (what < 3.5) {
		
		vec2 size = vec2(0.3, 0.16);
		vec2 q = fract(vAt / size) * size - size * 0.5;
		vec3 d = dice(floor(vAt.x / size.x), floor(vAt.y / size.y), seed);
		fTone *= 1.0 - 0.7 * (1.0 - box(q, size * 0.5 - 0.004));
		fTone = mix(fTone, fTone * 0.55, box(q - vec2(0.0, 0.038), vec2(0.115, 0.014)));
		fTone = mix(fTone, vec3(0.6, 0.58, 0.52) * (0.8 + 0.3 * d.x), box(q + vec2(0.0, 0.022), vec2(0.036, 0.01)));
		fTone = mix(fTone, vec3(0.5, 0.5, 0.48), box(q - vec2(0.115, -0.05), vec2(0.007)));
		
		if (d.y > 0.82) fTone = mix(fTone, vec3(0.62, 0.6, 0.55) * (0.7 + 0.5 * d.z), box(q - vec2(0.01, 0.036), vec2(0.09, 0.02)));
		fRough = 0.38;
	} else {
		
		float knobs = bars(p.y + 0.02, 0.036, 0.009, fPx.y);
		float names = band(p.x, -h.x + 0.02, h.x - 0.05, fPx.x) * knobs;
		float round_ = band(p.x, h.x - 0.04, h.x - 0.018, fPx.x) * knobs;
		fTone = mix(fTone, vec3(0.66, 0.64, 0.58), names * step(p.y, h.y - 0.1));
		fTone = mix(fTone, vec3(0.08), round_ * step(p.y, h.y - 0.1));
		float grid = max(bars(p.x, 0.012, 0.003, fPx.x), 0.0) * band(p.y, h.y - 0.08, h.y - 0.03, fPx.y) * band(abs(p.x), -1.0, 0.045, fPx.x);
		fTone *= 1.0 - 0.8 * grid;
		fRough = 0.3;
	}
}

void passage(float kind, float seed) {
	if (kind < 24.5) passFloor(seed);
	else if (kind < 25.5) passSide(seed);
	else if (kind < 26.5) passOver(seed);
	else {
		if (kind < 27.5) {
			fTone *= 0.88 + 0.24 * texture2D(uGrain, vAt * 1.1 + seed * 0.013).a;
			fRough = 0.42;
		} else if (kind < 28.5) passWood(seed);
		else if (kind < 29.5) passPlate(seed);
		else if (kind < 30.5) {
			fRough = 0.3;
			fGlow += (fTone * 0.5 + vec3(0.8, 0.6, 0.38)) * 1.7 * smoothstep(0.15, 0.7, uNight) * step(0.4, dot(fTone, vec3(0.6)));
		} else passStone(seed);
		
		if ((int(vKind.w + 0.5) & 1) != 0)
			sheltered(vec3(vRows.x * 0.1, (vPane.z - 1.5) / 0.8, vPane.w * 4.0), seed);
	}
}
`,de=`
 
vec3 gRise;
float gCrown = 1.0, gBeat = 0.0, gStairs = -1.0;
 
bool gShutters = false;
 
float gPair = 0.0;
 
vec3 gJoin, gFlat;

void rhythm(float seed) {
	float kind = vKind.x, n = vRows.x, storeys = vRows.y, storey = vRows.w;
	gRise = vec3(storey);
	gJoin = dice(seed, 6.0, 21.0);
	if (kind > 2.5) return;
	vec3 a = dice(seed, 3.0, 11.0), b = dice(seed, 4.0, 12.0);
	if (storeys > 2.5) {
		float low = min(storey, 2.6);
		float top = max(storey * (1.0 - (kind < 1.5 ? 0.26 : 0.1) * a.y), low);
		float tall = kind < 0.5 ? 0.05 + 0.13 * a.x : kind < 1.5 ? 0.12 * a.x : 0.0;
		float first = min(storey * (1.0 + tall), storeys * storey - top - low * (storeys - 2.0));
		gRise = vec3(first, (storeys * storey - first - top) / (storeys - 2.0), top);
		if (kind < 1.5 && a.z > 0.45) gCrown = 1.1 - 0.42 * a.z;
	}
	bool old = kind < 1.5;
	if (n > 3.5) gBeat = old
		? (b.x < 0.36 ? 0.0 : b.x < 0.62 ? 1.0 : b.x < 0.82 ? 2.0 : 3.0)
		: (b.x < 0.3 ? 0.0 : b.x < 0.48 ? 1.0 : 4.0);
	else if (n > 2.5) gBeat = b.x < 0.4 ? 0.0 : !old ? 4.0 : b.x < 0.75 ? 2.0 : 3.0;
	else if (n > 1.5 && b.x < 0.35) gBeat = 1.0;
	if (kind > 1.5 && n > 4.5 && storeys > 2.5 && b.y < 0.5) gStairs = floor(n * (0.3 + 0.4 * b.z));
	gShutters = kind > 0.5 && storeys < 5.5 && gBeat < 0.5 && gJoin.y > (kind < 1.5 ? 0.62 : 0.8);
}

 
float storeyAt(float v) {
	float s = vRows.y, all = s * vRows.w;
	if (s < 2.5) return clamp(floor(v / vRows.w) + 1.0, 1.0, max(s, 1.0));
	return v < gRise.x ? 1.0 : v > all - gRise.z ? s : 2.0 + min(floor((v - gRise.x) / gRise.y), s - 3.0);
}
float floorAt(float k) {
	if (k < 1.5) return 0.0;
	return gRise.x + (min(k, vRows.y) - 2.0) * gRise.y + (k > vRows.y + 0.5 ? gRise.z : 0.0);
}

 
float grand(float c) {
	float n = vRows.x;
	if (gBeat < 0.5 || gBeat > 3.5) return 1.0;
	if (gBeat < 1.5) return 0.0;
	return gBeat < 2.5 ? step(abs(2.0 * c - n + 1.0), 1.5) : step(min(c, n - 1.0 - c), 0.5);
}

 
vec2 columnAt(float c) {
	float n = vRows.x, bay = vSize.w, hx = vPane.x;
	float i = min(c, n - 1.0 - c), odd = mod(i, 2.0);
	float most = max(bay * 0.5 - 0.22, hx);
	if (abs(c - gStairs) < 0.5) return vec2(0.0, min(hx * 0.66, most));
	if (gBeat > 0.5 && gBeat < 1.5) {
		float off = max(min(0.17 * bay, bay * 0.5 - hx - 0.17), 0.0);
		return vec2(-off * sign(2.0 * c - n + 1.0) * (odd > 0.5 ? -1.0 : 1.0), hx);
	}
	float wide = gBeat < 0.5 ? 1.0 : gBeat < 3.5 ? (grand(c) > 0.5 ? 1.34 : 0.94) : (odd > 0.5 ? 0.68 : 1.32);
	return vec2(0.0, min(hx * wide, most));
}

 
float shellHigh(float hy) {
	float room = gRise.x - vPane.z - 2.0 * hy - 0.42;
	return gJoin.x > 0.5 && room >= 0.25 ? min(room, 0.62) : 0.0;
}

 
bool pillarAt(float c) {
	float half_ = vSize.w * 0.5, at = vSize.z + c * vSize.w;
	if (at <= 0.3 || at >= vSize.x - 0.3) return false;
	vec2 left = columnAt(c - 1.0), right = columnAt(c);
	if (c > 0.5 && half_ - left.x - left.y < 0.44) return false;
	return c > vRows.x - 0.5 || half_ + right.x - right.y >= 0.44;
}

 
vec3 roomOf(float seed, float c, float k) {
	vec3 d = dice(seed + c, k + 40.0, seed * 0.035);
	vec3 first = dice(seed, k, 31.0);
	gFlat = dice(seed + floor((c + floor(first.x * 3.0)) / (first.y < 0.5 ? 2.0 : 3.0)), k + 140.0, 5.0);
	if (d.x < 0.6) d.z = gFlat.z;
	return d;
}
`,b=`
 
vec2 rAt = vec2(0.0);
float rTop = 99.0, rLeft = 99.0, rRight = 99.0, rFoot = 99.0;
 
vec2 rSide = vec2(0.0);

void frameOf(float lean) {
	float low = vRows.x * 0.01 - 4.0, high = vRows.y * 0.01 - 4.0;
	float up = clamp((vAt.y - low) / max(high - low, 0.05), 0.0, 1.0);
	vec2 inset = vRows.zw - 100.0;
	rAt = vec2(vAt.x, vAt.y / lean);
	float long_ = max((high - low) / lean, 0.05);
	rSide = inset / long_;
	vec2 square = 1.0 / sqrt(1.0 + rSide * rSide);
	rLeft = (vAt.x - vSize.z - inset.x * up) * square.x;
	rRight = (vSize.z + vSize.x - inset.y * up - vAt.x) * square.y;
	rTop = (high - vAt.y) / lean;
	rFoot = (vAt.y - low) / lean;
}

 
float renewed(vec2 at, float seed, vec3 house) {
	float wide = 5.0 + 9.0 * house.x;
	float n = floor(at.x / wide + house.y);
	vec3 d = dice(seed, n, 31.0);
	float up = step(d.y * 9.0 - 2.5, at.y);
	return step(0.62, d.x) * mix(1.0, up, step(0.5, d.z)) * (0.4 + 0.6 * d.z);
}

 
void edges(vec3 tone, float px) {
	float cap = 1.0 - smoothstep(0.13, 0.13 + px, rTop);
	cap = max(cap, (1.0 - smoothstep(0.12, 0.12 + px, rLeft)) * step(0.25, rSide.x));
	cap = max(cap, (1.0 - smoothstep(0.12, 0.12 + px, rRight)) * step(0.25, rSide.y));
	float joint = bars(rAt.x, 0.36, 0.02, fPx.x) * (1.0 - smoothstep(0.1, 0.3, fPx.x));
	fTone = mix(fTone, tone * (1.16 - 0.5 * joint) + 0.012, cap * min(0.26 / px, 1.0));
	float sink = (1.0 - smoothstep(0.2, 0.2 + px, rLeft)) * step(rSide.x, -0.25);
	sink = max(sink, (1.0 - smoothstep(0.2, 0.2 + px, rRight)) * step(rSide.y, -0.25));
	fTone = mix(fTone, vec3(0.13, 0.135, 0.14), sink * min(0.4 / px, 1.0));
	
	fTone *= 1.0 - 0.2 * exp(-max(min(rLeft + 99.0 * step(-0.25, rSide.x), rRight + 99.0 * step(-0.25, rSide.y)), 0.0) * 1.2);
	fTone = mix(fTone, vec3(0.2, 0.205, 0.21), (1.0 - smoothstep(0.14, 0.14 + px, rFoot)) * min(0.3 / px, 1.0));
	
	float guard = band(rFoot, 0.74, 0.79, px) + band(rFoot, 0.9, 0.95, px);
	float shade = band(rFoot, 0.52, 0.74, px) * 0.35 * step(0.15, uSun.y);
	float posts = bars(rAt.x, 0.8, 0.03, fPx.x) * band(rFoot, 0.7, 0.98, px);
	fTone = mix(fTone * (1.0 - shade), vec3(0.09, 0.075, 0.065), clamp(guard + posts, 0.0, 1.0) * 0.85);
}

 
void opening(vec2 p, vec3 d, bool dormer, float px) {
	vec2 sun = vec2(dot(uSun.xz, normalize(vec2(vUpward.z, -vUpward.x) + 1e-5)), 0.0);
	if (!dormer) {
		vec2 h = vec2(0.39 + 0.16 * step(0.7, d.x), 0.6);
		fTone = mix(fTone, vec3(0.2, 0.205, 0.21), box(p, h + 0.09));
		float pane = box(p, h);
		fTone = mix(fTone, vec3(0.055, 0.075, 0.1), pane);
		fRough = mix(fRough, 0.12, pane);
		fGlow = vec3(1.0, 0.62, 0.3) * pane * uNight * 0.35 * step(d.y, 0.16);
		return;
	}
	float wide = 0.72 + 0.7 * step(0.72, d.x);
	
	float drop = clamp(-sun.x * 2.2, -1.5, 1.5);
	fTone *= 1.0 - 0.52 * box(p - vec2(drop * 0.5, 0.1), vec2(wide + abs(drop) * 0.5, 0.8)) * step(0.05, uSun.y);
	vec3 lid = d.y < 0.55 ? vec3(0.22, 0.225, 0.23) : fTone * 1.05;
	fTone = mix(fTone, lid, box(p - vec2(0.0, 0.22), vec2(wide + 0.12, 0.72)));
	fTone = mix(fTone, vec3(0.56, 0.52, 0.45), box(p + vec2(0.0, 0.66), vec2(wide, 0.17)));
	fTone = mix(fTone, vec3(0.04, 0.05, 0.06), box(p + vec2(0.0, 0.66), vec2(wide * 0.62, 0.12)));
}

 
void terrace(vec2 p) {
	vec2 h = vec2(1.35, 1.05);
	fTone = mix(fTone, vec3(0.24, 0.245, 0.25), box(p, h + 0.14));
	vec3 floor_ = vec3(0.3, 0.25, 0.2) * (0.8 + 0.2 * step(0.5, fract(p.x * 7.0)));
	floor_ *= 1.0 - 0.6 * step(0.05, uSun.y) * box(p + vec2(0.35, 0.3), vec2(1.1, 0.8));
	vec3 back = mix(vec3(0.5, 0.47, 0.42), vec3(0.05, 0.06, 0.075), box(p - vec2(0.2, 0.7), vec2(0.75, 0.3)));
	fTone = mix(fTone, mix(floor_, back, step(0.35, p.y)), box(p, h));
}

 
void openings(float seed, vec3 house, bool yard, int first, float px) {
	if (rTop > 90.0 || px > 1.6) return;
	float bay = 2.7 + 1.5 * house.y;
	float n = floor(rAt.x / bay);
	float share = house.z < 0.2 ? 0.0 : (yard ? 0.62 : 0.5);
	for (int row = first; row < 3; row++) {
		float r = float(row);
		vec3 d = dice(seed, n, 50.0 + r);
		if (d.z > share * (1.0 - 0.36 * r)) continue;
		bool dormer = row == 0 && house.x < 0.72;
		vec2 middle = vec2((n + 0.5 + (dormer ? 0.0 : (d.x - 0.5) * 0.4)) * bay, row == 0 ? 2.05 + house.x : 2.6 + r * 2.6 + d.y * 0.7);
		
		float k = middle.x - rAt.x, up = middle.y - rFoot;
		float left = rLeft + k - rSide.x * up, right = rRight - k - rSide.y * up;
		if (min(left, right) < 1.5 || rTop - up < 1.1) continue;
		vec2 p = vec2(rAt.x - middle.x, rFoot - middle.y);
		if (row == 1 && yard && fract(d.y * 7.0) < 0.22 && rTop - up > 2.4) terrace(p);
		else opening(p, d, dormer, px);
	}
}

 
void decks(float seed, vec3 house, int bits, float px) {
	vec4 stones = texture2D(uGrain, vCity.xz * 1.9);
	vec4 wide = texture2D(uGrain, vCity.xz * 0.06 + house.xy);
	vec4 mid = texture2D(uGrain, vCity.xz * 0.23 + house.yx);
	if ((bits & 4) != 0) {
		
		fTone = mix(vec3(0.3, 0.31, 0.32), vec3(0.17, 0.13, 0.11), step(0.72, house.z));
		fTone *= 0.86 + 0.24 * mid.a;
		fRough = 0.6;
		return;
	}
	if (house.x < 0.68) fTone *= 0.86 + 0.28 * wide.g + (stones.r - 0.5) * 0.6;
	else {
		
		vec2 at = vAt;
		float roll = floor(at.x / 1.05);
		vec3 d = dice(seed, roll, floor(at.y / 7.5 + fract(roll * 0.37)));
		float near_ = 1.0 - smoothstep(0.5, 1.6, px);
		fTone *= 0.9 + 0.22 * wide.g + (d.x - 0.5) * 0.12 * near_;
		fTone *= 1.0 - 0.11 * bars(at.x, 1.05, 0.03, fPx.x);
	}
	
	fTone *= 1.0 - 0.12 * smoothstep(0.55, 0.8, mid.a * 0.6 + wide.a * 0.4);
	float rim = min(min(vAt.x, vSize.x - vAt.x), min(vAt.y, vSize.y - vAt.y));
	fTone *= 1.0 - 0.25 * exp(-max(rim, 0.0) * 0.9);
	
	float moss = smoothstep(0.6, 0.9, wide.a) * (0.1 + 0.3 * exp(-max(rim, 0.0) * 0.35));
	fTone = mix(fTone, vec3(0.13, 0.13, 0.08), moss);
	fRough = 0.95;
}

void tiles(vec2 at, vec3 n, float seed, vec3 house) {
	vec4 far = texture2D(uGrain, at * 0.031 + house.xy);
	vec4 mid = texture2D(uGrain, at * vec2(0.21, 0.13) + house.yz);
	vec4 run = texture2D(uGrain, vec2(at.x * 0.09, at.y * 0.02) + house.zx);
	
	vec2 tile = house.z < 0.6 ? vec2(0.18, 0.165) : vec2(0.21, 0.32);
	float row = floor(at.y / tile.y);
	float shift = mod(row, 2.0) * 0.5;
	float up = fract(at.y / tile.y);
	vec3 d = dice(floor(at.x / tile.x + shift), row, seed);
	float fine = 1.0 - smoothstep(0.28, 0.75, max(fPx.x / tile.x, fPx.y / tile.y));
	float anew = renewed(at, seed, house);
	
	fTone = mix(fTone, fTone * vec3(1.36, 1.2, 1.1), anew * 0.75);
	fTone = mix(fTone, vec3(dot(fTone, vec3(0.4, 0.4, 0.2))) * vec3(1.06, 0.99, 0.94), (1.0 - anew) * 0.42 * far.a);
	
	fTone *= 1.0 + (d.x - 0.5) * 0.4 * fine;
	fTone = mix(fTone, fTone * vec3(1.35, 1.12, 0.95), step(0.955, d.y) * fine);
	float coarse = 1.0 - smoothstep(0.3, 0.8, fPx.y / tile.y);
	float edge = bars(at.y, tile.y, 0.022, fPx.y);
	fTone *= 1.0 - 0.46 * edge * coarse - 0.07 * (1.0 - coarse);
	float side = bars(at.x + shift * tile.x, tile.x, 0.009, fPx.x);
	fTone *= 1.0 - 0.4 * side * fine;
	fLean.y = -0.35 * fine * smoothstep(0.0, 0.25, up);
	fTone *= 0.66 + 0.42 * far.g + 0.26 * mid.a;
	
	float moss = smoothstep(0.5, 0.8, run.b * 0.6 + mid.a * 0.4) * (0.4 + 0.4 * step(n.z, -0.2)) * (1.0 - anew * 0.8);
	fTone = mix(fTone, vec3(0.085, 0.08, 0.06), moss * 0.6);
	fRough = 0.86;
}

 
void sheets(vec2 at, float seed, vec3 house, bool copper) {
	vec4 far = texture2D(uGrain, at * 0.031 + house.xy);
	vec4 run = texture2D(uGrain, vec2(at.x * 0.11, at.y * 0.018) + house.zx);
	vec4 thin = texture2D(uGrain, vec2(at.x * 0.42, at.y * 0.05) + house.yx);
	float every = copper ? 0.55 : 0.62;
	float seam = bars(at.x, every, 0.018, fPx.x);
	float fine = 1.0 - smoothstep(0.04, 0.12, fPx.x);
	float x = (fract(at.x / every + 0.5) - 0.5) * every;
	fTone *= 1.0 - 0.3 * seam;
	fLean.x = clamp(x / 0.02, -1.0, 1.0) * step(abs(x), 0.03) * fine * 0.8;
	float sheet = dice(floor(at.x / every + 0.5), floor(at.y / 2.4), seed).x;
	float lap = bars(at.y, 2.4, 0.02, fPx.y);
	fTone *= (0.8 + 0.28 * far.g + 0.16 * (sheet - 0.5) + 0.2 * run.b) * (1.0 - 0.2 * lap);
	if (copper) {
		
		fTone = mix(fTone, fTone * vec3(1.2, 1.16, 1.1), smoothstep(0.45, 0.8, far.a));
		fTone = mix(fTone, vec3(0.12, 0.12, 0.09), smoothstep(0.52, 0.86, thin.b * 0.6 + run.b * 0.4) * 0.62);
	} else fTone *= 1.0 - 0.3 * smoothstep(0.55, 0.85, thin.b * 0.55 + run.b * 0.45);
	fRough = copper ? 0.68 : 0.52;
}

 
const vec3 DAYLIGHT = vec3(1.27, 1.04, 0.74), ON_CLAY = vec3(1.05, 1.0, 0.72);
 
const vec3 ON_DECK = vec3(1.14, 1.03, 0.86), ON_COPPER = vec3(1.08, 1.02, 0.92);

void roofing(float cover, float seed) {
	vec3 n = normalize(vUpward);
	float lean = max(sqrt(max(1.0 - n.y * n.y, 0.0)), 0.05);
	vec2 across = normalize(vec2(-n.z, n.x) + 1e-5);
	
	bool own = vRows.y > 0.5;
	vec2 at = own ? vec2(vAt.x, vAt.y / lean) : vec2(dot(vCity.xz, across), vCity.y / lean);
	fPx = max(vec2(length(vec2(dFdx(at.x), dFdy(at.x))), length(vec2(dFdx(at.y), dFdy(at.y)))), 1e-4);
	vec3 house = dice(seed, 3.0, 8.0);
	int bits = int(vKind.w + 0.5);
	if (cover < 16.5 || lean < 0.12) {
		
		if (cover > 16.5) fTone = mix(vec3(0.095, 0.084, 0.074), vec3(0.2, 0.185, 0.165), house.y);
		fPx = max(vec2(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y)))), 1e-4);
		decks(seed, house, bits, max(fPx.x, fPx.y));
		fTone *= ON_DECK;
		return;
	}
	if (cover < 17.5) tiles(at, n, seed, house);
	else sheets(at, seed, house, cover > 18.5);
	vec3 light = cover < 17.5 ? ON_CLAY : cover > 18.5 ? ON_COPPER : DAYLIGHT;
	if (!own) {
		fTone *= light;
		return;
	}
	frameOf(lean);
	vec3 tone = fTone;
	if ((bits & 10) != 0) openings(seed, house, (bits & 1) != 0, (bits & 2) != 0 ? 0 : 1, max(fPx.x, fPx.y));
	edges(tone, fPx.y);
	fTone *= light;
}

 
void stuff(float kind, float seed) {
	vec4 g = texture2D(uGrain, vAt * 0.31 + seed * 0.013);
	
	
	if (kind < 9.5 && vKind.w > 63.5) fFree = 1.0;
	if (kind < 8.5) weather(vAt.x, vAt.y, vAt.y + 3.0, dice(seed, 1.0, 5.0));
	else if (kind < 9.5) bricks(vAt.x, vAt.y);
	else if (kind < 10.5) {
		fTone *= 0.9 + 0.2 * g.a;
		
		if (vKind.w > 7.5) fTone *= 1.0 - 0.27 * bars(vAt.x, 0.19, 0.045, fPx.x);
	}
	else if (kind < 11.5) {
		fTone *= 0.9 + 0.2 * g.a;
		fRough = 0.48;
		
		if (vKind.w > 7.5) fTone *= 1.0 - mix(0.3, 0.62 * smoothstep(0.55, 1.0, fract(vAt.y / 0.055)), 1.0 - smoothstep(0.015, 0.04, fPx.y));
	} else if (kind > 14.5) {
		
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
		
		vec4 a = texture2D(uGrain, vAt * 0.9 + seed * 0.013);
		vec4 b = texture2D(uGrain, vAt * 2.1 + seed * 0.029);
		
		bool one = vKind.w > 0.5;
		if (!one) fTone = mix(vec3(0.035, 0.075, 0.018), vec3(0.17, 0.29, 0.07), b.r * 0.6 + a.r * 0.5);
		vec3 bloom = fract(seed * 0.13) < 0.7 ? vec3(0.5, 0.025, 0.02) : vec3(0.55, 0.16, 0.24);
		if (!one) {
			
			float heads = a.a * 0.45 + b.a * 0.22 + a.r * 0.33 - 0.12 * (1.0 - uBloom);
			fTone = mix(fTone, bloom * (0.55 + 0.7 * b.a), smoothstep(0.49, 0.57, heads));
			fLean = (b.ra - 0.5) * 1.6;
		}
		
		fTone = mix(vec3(0.012, 0.03, 0.016) * (0.6 + 1.1 * b.r), fTone, step(0.01, uBloom));
		fRough = 0.8;
	} else if (kind > 12.5) {
		vec2 p = vAt - vec2(0.42, 0.65);
		float pane = box(p, vec2(0.34, 0.56));
		fTone = mix(fTone, vec3(0.03), pane);
		fGlass = pane;
		fRough = mix(0.5, 0.04, pane);
		
		float room = 0.45 + 0.75 * smoothstep(-0.6, 0.5, p.y + p.x * (fract(seed * 0.29) - 0.5));
		fGlow = lampOf(fract(seed * 0.13)) * pane * room * uNight * 0.3 * step(fract(seed * 0.71), litShare(false));
	} else {
		float stripe = bars(vAt.x, 0.56, 0.14, fPx.x);
		fTone = mix(fTone, vec3(0.74, 0.7, 0.62), stripe * step(0.5, fract(seed * 0.37)));
	}
}
`;function x(e){let t=Math.imul(e+1,0x9e3779b1)>>>0;return()=>{t=Math.imul(t^t>>>15,0x85ebca77)+0x9e3779b9>>>0;let e=Math.imul(t^t>>>13,0xc2b2ae3d);return e^=e>>>16,(e>>>0)/4294967296}}var S=([e,t,n],r=0)=>`hsl(${e} ${t}% ${Math.min(Math.max(n+r,0),100)}%)`,C=(e,t)=>e[Math.min(Math.floor(t*e.length),e.length-1)];function w(e,t,n,r,i=22){let a=e.createLinearGradient(t,0,n,0);a.addColorStop(0,S(r,-i*.7)),a.addColorStop(.36,S(r,i*.35)),a.addColorStop(.6,S(r)),a.addColorStop(1,S(r,-i)),e.fillStyle=a}function T(e,t,n=!1){e.beginPath();let r=t.length;if(!n)t.forEach(([t,n],r)=>r?e.lineTo(t,n):e.moveTo(t,n));else for(let n=0;n<=r;n++){let[i,a]=t[n%r],[o,s]=t[(n+1)%r],[c,l]=[(i+o)/2,(a+s)/2];n?e.quadraticCurveTo(i,a,c,l):e.moveTo(c,l)}e.closePath(),e.fill()}function E(e,t,n,r,i,a=0){e.beginPath(),e.ellipse(t,n,Math.max(r,.1),Math.max(i,.1),a,0,Math.PI*2),e.fill()}function D(e,t,n,r,i){let[a,o]=t,[s,c,l]=n;w(e,a-s,a+s,r),T(e,[[a-s,o-l],[a+s,o-l],[a+c,o],[a-c,o]]),E(e,a,o,c,c*.16),e.fillStyle=i,E(e,a,o-l,s,s*.2)}function O(e,t,n,r,i,a=`#333`){e.fillStyle=`#efece2`,e.fillRect(t,n,r,i),e.fillStyle=a;for(let a=0;a<2;a++)e.fillRect(t+r*.16,n+i*(.25+a*.32),r*.66,i*.13)}function k(e,t,n,r,i){let a=[26+i()*8,56,32+i()*16],o=e.createRadialGradient(t-r*.3,n-r*.8,1,t,n-r*.4,r*1.1);o.addColorStop(0,S(a,20)),o.addColorStop(.6,S(a)),o.addColorStop(1,S(a,-18)),e.fillStyle=o,E(e,t,n-r*.48,r,r*.5),e.strokeStyle=S([38,50,74]),e.lineWidth=Math.max(r*.09,1.4);for(let i=-1;i<=1;i++)e.beginPath(),e.moveTo(t+(i*.45-.14)*r,n-r*.88),e.lineTo(t+(i*.45+.12)*r,n-r*.42),e.stroke()}function fe(e,t,n,r){for(let[i,a]of[[.36,`hsl(20 62% 22%)`],[.24,`hsl(24 66% 36%)`]])e.strokeStyle=a,e.lineWidth=r*i,e.beginPath(),e.arc(t-r*.45,n,r*.5,.6,Math.PI*1.75),e.arc(t+r*.45,n,r*.5,Math.PI*1.25,Math.PI*2.45),e.lineTo(t-r*.5,n+r*.65),e.moveTo(t-r*.05,n+r*.3),e.lineTo(t+r*.5,n+r*.65),e.stroke()}function pe(e,t,n,r,i){e.fillStyle=`#ddd8cc`,e.fillRect(t-r*.1,n-r*.5,r*.2,r*.5),E(e,t,n-r*.5,r*1.12,r*.18);let a=C([[18,50,18],[345,60,62],[44,56,80],[30,60,46],[20,30,90]],i());D(e,[t,n-r*.52],[r,r,r*.62],a,S(a,10)),e.fillStyle=i()<.5?`hsl(352 76% 42%)`:`hsl(40 40% 92%)`;for(let i=0;i<7;i++){let a=i/7*Math.PI*2;E(e,t+Math.cos(a)*r*.78,n-r*1.16+Math.sin(a)*r*.14,r*.11,r*.1)}}function me(e,t,n,r,i){for(let a=0;a<9;a++)k(e,t+(i()*2-1)*r*.7,n-r*(.45+i()*.3),r*.34,i);w(e,t-r,t+r,[34,44,44],18),T(e,[[t-r,n-r*.55],[t+r,n-r*.55],[t+r*.82,n],[t-r*.82,n]]),e.fillStyle=`rgba(40,20,5,0.35)`;for(let i=0;i<4;i++)for(let a=i%2;a<12;a+=2)e.fillRect(t-r*.9+a/12*r*1.8,n-r*(.5-i*.13),r*.14,r*.09)}function he(e,t,n){let r=x(31),i=n/.64;e.lineCap=`round`;for(let a=.2*i;a<t-.22*i;a+=(.32+r()*.1)*i){let t=r();if(t<.26)me(e,a,n,.17*i,r);else if(t<.48){for(let t=0;t<3;t++)k(e,a+(t-1)*.07*i,n-t%2*.09*i,.12*i,r);k(e,a,n-.15*i,.11*i,r)}else if(t<.64){e.fillStyle=`hsl(30 30% 30%)`,e.fillRect(a-.005*i,n-.5*i,.012*i,.5*i);for(let t=0;t<3;t++)fe(e,a+(t%2?.04:-.03)*i,n-(.14+t*.14)*i,.07*i)}else pe(e,a,n-(r()<.5?.16*i:0),.13*i,r);r()<.7&&O(e,a+.08*i,n-.07*i,.08*i,.06*i)}}function ge(e,t,n,r,i,a){let o=C([[110,40,14],[96,34,24],[28,50,22],[10,60,20],[48,50,62],[200,14,72]],a());w(e,t-r,t+r,o,20),T(e,[[t-r,n],[t-r,n-i*.58],[t-r*.36,n-i*.76],[t-r*.36,n-i],[t+r*.36,n-i],[t+r*.36,n-i*.76],[t+r,n-i*.58],[t+r,n]]),e.fillStyle=S(C([[0,60,30],[44,50,50],[0,0,14]],a())),e.fillRect(t-r*.42,n-i,r*.84,i*.13),O(e,t-r*.86,n-i*.46,r*1.72,i*.26,S([a()*360,40,30])),e.fillStyle=`rgba(255,255,255,0.35)`,e.fillRect(t-r*.7,n-i*.56,r*.2,i*.5)}function _e(e,t,n){let r=x(43),i=n/.44;for(let a=.03*i;a<t-.2*i;){let[o,s]=[r(),2+Math.floor(r()*5)],[c,l]=[Math.floor(r()*1e6),a];for(let r=0;r<s&&a<t-.12*i;r++){let t=x(c),s=(.026+t()*.022)*i;a=l+(r+.5)*s*2.25;let u=(.13+t()*.17)*i,d=[t()*360,25+t()*45,30+t()*50];o<.45?ge(e,a,n,s*.9,Math.max(u,.2*i),t):o<.7?(D(e,[a,n],[s,s,u*.62],d,S(d,-10)),D(e,[a,n-u*.62],[s*.9,s*.9,u*.12],[40,30,60],`#ccc3a8`),O(e,a-s*.8,n-u*.45,s*1.6,u*.26)):(e.fillStyle=S(d),e.fillRect(a-s,n-u,s*2,u),e.fillStyle=S(d,-14),e.fillRect(a+s*.7,n-u,s*.3,u),e.fillStyle=S([d[0]+40,30,86]),e.fillRect(a-s*.7,n-u*.82,s*1.3,u*.3))}a=l+s*.09*i+r()*.1*i}}function ve(e,t,n){let r=x(57),i=n/1.28;for(let a=.2*i;a<t-.25*i;a+=(.24+r()*.18)*i){let t=C([0,0,.22,.42],r())*i,[o,s]=[n-t,(.1+r()*.05)*i];t&&(e.fillStyle=`hsl(28 26% 34%)`,e.fillRect(a-s*1.4,o,s*2.8,t));let c=(.22+r()*.34)*i,l=C([[350,74,50],[48,88,58],[320,52,66],[0,0,94],[270,44,56],[18,86,56]],r());for(let t=0;t<90;t++){let n=(r()*2-1)*s*1.7,u=o-.18*i-r()*c,d=t>40&&u<o-.18*i-c*.3;e.fillStyle=d?S(l,r()*24-14):S([92+r()*40,38,16+r()*22]),E(e,a+n,u,(d?.022:.03)*i,(d?.02:.012)*i,r()*3)}D(e,[a,o],[s,s*.78,.2*i],C([[210,6,52],[18,46,42],[0,0,24]],r()),`hsl(100 30% 12%)`)}}var A=[[0,52,36],[214,40,32],[40,50,72],[150,26,30],[0,0,90],[24,70,52],[0,0,14],[196,44,58],[330,40,48],[52,70,60]];function ye(e,t,n){let r=x(61),i=n/.44;for(let a=.02*i;a<t-.24*i;){if(r()<.4){let[t,o]=[(.13+r()*.07)*i,(.2+r()*.1)*i],s=C(A,r());e.fillStyle=S(s),e.fillRect(a,n-o,t,o),e.fillStyle=S([s[0]+150,34,s[2]>50?24:78]),r()<.5?E(e,a+t/2,n-o*.42,t*.3,o*.2):e.fillRect(a+t*.12,n-o*.6,t*.76,o*.34);for(let r=0;r<2;r++)e.fillRect(a+t*.15,n-o*(.9-r*.1),t*.6,o*.05);e.fillStyle=`rgba(255,255,255,0.25)`,e.fillRect(a,n-o,t*.05,o),a+=t+.03*i;continue}let t=a+(.2+r()*.3)*i;for(;a<t;){let[t,o]=[(.012+r()*.026)*i,(.19+r()*.1)*i],s=C(A,r());w(e,a,a+t,s,14),e.fillRect(a,n-o,t-.7,o),e.fillStyle=S(s,s[2]>50?-34:40),e.fillRect(a+t*.3,n-o*.86,t*.4,o*.42),a+=t}a+=.02*i}}function be(e,t,n,r,i){let a=i()<.6?[220,14,16]:[40,20,84];w(e,t-r,t+r,a,14),T(e,[[t-r*.35,n-r*2.5],[t+r*.35,n-r*2.5],[t+r*.45,n-r*1.7],[t+r*1.15,n-r*1.2],[t+r*.8,n],[t-r*.8,n],[t-r*1.15,n-r*1.2],[t-r*.45,n-r*1.7]],!0),e.fillStyle=i()<.5?`hsl(46 80% 62%)`:`hsl(200 20% 92%)`;for(let i=0;i<=18;i++){let a=i/18*Math.PI;E(e,t+Math.cos(a)*r*.5,n-r*1.75+Math.sin(a)*r*.85,r*.06,r*.06)}E(e,t,n-r*.75,r*.13,r*.17)}function j(e,t,n,r,i){e.fillStyle=S(i()<.5?[24,44,24]:[0,0,60]),e.fillRect(t-r*.3,n-r*3,r*.6,r*3),e.fillStyle=i()<.4?`hsl(44 60% 58%)`:`hsl(210 8% 78%)`,E(e,t,n-r*1.6,r*.62,r*.62),e.fillStyle=i()<.5?`#f4f2ea`:`#1c2230`,E(e,t,n-r*1.6,r*.48,r*.48),e.strokeStyle=`#888`,e.lineWidth=1,e.beginPath(),e.moveTo(t-r*.25,n-r*1.8),e.lineTo(t,n-r*1.6),e.lineTo(t+r*.1,n-r*1.95),e.stroke()}function M(e,t,n){let r=x(71),i=n/.44;for(let a=.12*i;a<t-.14*i;a+=(.15+r()*.12)*i){let t=r(),o=C([0,.05,.1],r())*i;e.fillStyle=S([36,12,80-o*.4]),e.fillRect(a-.05*i,n-o,.1*i,o);let s=n-o;if(t<.36)be(e,a,s,.075*i,r);else if(t<.62)j(e,a,s,.04*i,r);else if(t<.8){let t=C([[210,40,74],[0,0,94],[14,50,44]],r());D(e,[a,s],[.045*i,.03*i,.13*i],t,S(t,-20))}else{e.strokeStyle=S([r()*40,40,18]),e.lineWidth=.007*i;for(let t of[-1,1])e.beginPath(),e.ellipse(a+t*.032*i,s-.09*i,.026*i,.02*i,0,0,7),e.stroke()}}}function N(e,t,n,r,i,a,o){for(let s=0;s<i;s++)e.fillRect(t,n+s*a,r*(.55+o()*.45),a*.42)}var xe=[`Mo`,`Di`,`Mi`,`Do`,`Fr`,`Sa`];function Se(e,t){e.fillStyle=`#f3f1ea`,e.fillRect(t*.16,t*.06,t*.68,t*.88),e.fillStyle=`#23262b`,e.font=`700 ${t*.1}px Arial, sans-serif`,e.textAlign=`center`,e.fillText(`Öffnungszeiten`,t/2,t*.2,t*.6),e.font=`${t*.085}px Arial, sans-serif`,xe.forEach((n,r)=>e.fillText(`${n}  ${r<5?`10 – 19`:`10 – 18`}`,t/2,t*(.34+r*.095)))}function Ce(e,t,n){for(let r=0;r<6;r++){let[i,a]=[t*(.22+r%2*.4),t*(.14+Math.floor(r/2)*.31)];e.fillStyle=S(C(A,n())),n()<.4?E(e,i+t*.1,a+t*.09,t*.12,t*.12):e.fillRect(i,a,t*.3,t*.19),e.fillStyle=`rgba(255,255,255,0.85)`,e.fillRect(i+t*.05,a+t*.07,t*.16,t*.05)}}var P=[`Neu`,`20 %`,`Offen`,`Angebot`,`Herbst`];function we(e,t,n,r){let i=C(A,r()),a=e.createLinearGradient(0,0,t,t);a.addColorStop(0,S(i,12)),a.addColorStop(1,S([i[0]+30,i[1],i[2]],-10)),e.fillStyle=a,e.fillRect(t*.14,0,t*.72,t);let o=i[2]>55?`#22242a`:`#f4efe4`;e.fillStyle=o,n<P.length?(e.font=`800 ${t*.26}px Arial, sans-serif`,e.textAlign=`center`,e.fillText(P[n],t/2,t*.46,t*.62)):(e.fillStyle=S([i[0]+180,30,70]),E(e,t*(.4+r()*.2),t*.4,t*.2,t*(.16+r()*.12)),e.fillStyle=o,e.fillRect(t*.22,t*.72,t*.5,t*.07)),N(e,t*.22,t*.83,t*.5,2,t*.06,r)}function Te(e,t,n){e.fillStyle=`hsl(28 34% 30%)`,e.fillRect(t*.14,0,t*.72,t),e.fillStyle=`#20231f`,e.fillRect(t*.19,t*.05,t*.62,t*.9),e.fillStyle=`#d9d6c8`,N(e,t*.26,t*.14,t*.4,9,t*.088,n)}var Ee=[3,5,7,8,11,12,14,16,19,21,23,24,27,30,32,36];function F(e,t,n){for(let r=0;r<4;r++){let[i,a]=[r%2*t*.5,Math.floor(r/2)*t*.5];e.fillStyle=`#e9ecee`,e.fillRect(i+t*.02,a+t*.07,t*.46,t*.36),e.fillStyle=`#1b3a7a`,e.fillRect(i+t*.035,a+t*.085,t*.43,t*.33),e.fillStyle=`#f3f4f2`,e.font=`600 ${t*.27}px Arial, sans-serif`,e.textAlign=`center`,e.fillText(String(Ee[n+r]),i+t*.25,a+t*.345)}}function De(e,t,n){let r=x(83);for(let t=0;t<16;t++)e.save(),e.translate(t*n,0),e.beginPath(),e.rect(2,2,n-4,n-4),e.clip(),t===0?Se(e,n):t<3?Ce(e,n,r):t===3?Te(e,n,r):t===4?O(e,n*.2,n*.3,n*.6,n*.4):t>11?F(e,n,(t-12)*4):we(e,n,t-5,r),e.restore()}var I=[[222,32,20],[215,10,28],[32,26,60],[38,26,82],[8,40,36],[348,34,28],[90,12,30],[208,30,44],[0,0,11],[40,8,86],[24,34,34],[210,6,58],[222,24,30],[30,10,46],[150,18,24],[14,44,46]];function L(e,t,n,r,i,a){for(let o=0;o<7;o++){let o=t+(a()*2-1)*n*.85;e.strokeStyle=a()<.5?`rgba(0,0,0,0.2)`:`rgba(255,255,255,0.13)`,e.lineWidth=1+a()*1.4,e.beginPath(),e.moveTo(o,r),e.lineTo(o+(o-t)*.18,i),e.stroke()}}function R(e,{x:t,foot:n,m:r,chance:i},a){for(let o of[-1,1])w(e,t+o*.09*r-.07*r,t+o*.09*r+.07*r,a,16),T(e,[[t+o*.005*r,n-.96*r],[t+o*.165*r,n-.96*r],[t+o*.145*r,n-.06*r],[t+o*.045*r,n-.06*r]]),e.fillStyle=S([25,30,16+i()*14]),E(e,t+o*.1*r,n-.035*r,.065*r,.035*r)}function z(e,t,n,r,i){let{x:a,foot:o,m:s,chance:c}=t;e.fillStyle=`rgb(206,190,172)`;for(let t of[-1,1])e.fillRect(a+t*.07*s-.03*s,o-i*s,.06*s,i*s);w(e,a-r*s,a+r*s,n,24),T(e,[[a-.125*s,o-1.08*s],[a+.125*s,o-1.08*s],[a+r*s,o-i*s],[a-r*s,o-i*s]]),L(e,a,r*s*.6,o-+s,o-i*s,c)}function B(e,{x:t,foot:n,m:r,chance:i},a,o,s){let c=e=>n-e*r;for(let n of[-1,1])w(e,t+n*.23*r-.05*r,t+n*.23*r+.05*r,a,18),T(e,[[t+n*.15*r,c(1.45)],[t+n*.215*r,c(1.42)],[t+n*.275*r,c(1.12)],[t+n*.265*r,c(.86)],[t+n*.205*r,c(.86)],[t+n*.2*r,c(1.15)]],!0);w(e,t-.2*r,t+.2*r,a,22),T(e,[[t-.06*r,c(1.5)],[t+.06*r,c(1.5)],[t+.2*r,c(1.43)],[t+.15*r,c(1.08)],[t+(o<.8?.21:.165)*r,c(o)],[t-(o<.8?.21:.165)*r,c(o)],[t-.15*r,c(1.08)],[t-.2*r,c(1.43)]]),L(e,t,.14*r,c(1.2),c(o),i),s&&(e.fillStyle=S([210,10,90]),T(e,[[t-.05*r,c(1.49)],[t+.05*r,c(1.49)],[t,c(1.18)]]),e.strokeStyle=`rgba(0,0,0,0.45)`,e.lineWidth=1.5,e.beginPath(),e.moveTo(t-.06*r,c(1.49)),e.lineTo(t,c(1.17)),e.lineTo(t+.06*r,c(1.49)),e.moveTo(t,c(1.17)),e.lineTo(t,c(o)),e.stroke())}function Oe(e,t,n){let{x:r,foot:i,m:a,chance:o}=t,[s,c]=[C(I,o()),C(I,o())],l=C([[32,18,78],[0,0,92],[30,14,30],[28,24,62]],o());e.fillStyle=`rgba(40,36,32,0.9)`,E(e,r,i-2,.2*a,.03*a),w(e,r-.05*a,r+.05*a,l,14),e.fillRect(r-.04*a,i-1.6*a,.08*a,.14*a);let u=n?o()*.5:.5+o()*.5;u<.34?(R(e,t,c),B(e,t,s,o()<.4?.62:.88,!0)):u<.5?(R(e,t,c),B(e,t,s,.9,!1)):u<.82?(z(e,t,s,.2+o()*.13,.34+o()*.3),B(e,t,s,1.06,!1)):(z(e,t,c,.22,.45),B(e,t,s,.98,o()<.5)),o()<.75&&(w(e,r-.08*a,r+.08*a,l,18),E(e,r,i-1.7*a,.078*a,.115*a)),o()<.3&&V(e,r+.27*a,i-.62*a,.13*a,C(I,o()))}function ke(e,t,n){let r=x(11),i=n/2;for(let a=.4*i;a<t-.3*i;a+=(.52+r()*.42)*i)Oe(e,{x:a,foot:n-3,m:i,chance:r},a<t/2)}function V(e,t,n,r,i){e.strokeStyle=S(i,-12),e.lineWidth=Math.max(r*.12,1.5),e.beginPath(),e.ellipse(t,n-r*1.35,r*.55,r*.75,0,Math.PI,0),e.stroke(),w(e,t-r,t+r,i,20),T(e,[[t-r*.82,n-r*1.4],[t+r*.82,n-r*1.4],[t+r,n],[t-r,n]]),e.fillStyle=`rgba(0,0,0,0.25)`,e.fillRect(t-r*.85,n-r*.95,r*1.7,1.5),e.fillStyle=`hsl(44 50% 60%)`,e.fillRect(t-r*.1,n-r*1.05,r*.2,r*.2)}function H(e,t,n,r,i,a){let o=a*r;w(e,t-r/2,t+r/2,i,18),T(e,[[t-r*.5,n-o-r*.36],[t-r*.22,n-o-r*.36],[t+r*.08,n-r*.2-o*.3],[t+r*.55,n-r*.1],[t+r*.5,n],[t+r*.1,n],[t-r*.5,n-o]],!0),e.fillStyle=S(i,-18),e.fillRect(t-r*.46,n-o,r*.16,o),e.fillRect(t-r*.45,n-2,r*.95,2)}function Ae(e,t,n,r,i){w(e,t-r,t+r,i,20),E(e,t,n-r*.1,r,r*.2),w(e,t-r*.6,t+r*.6,i,22),T(e,[[t-r*.62,n-r*.1],[t-r*.6,n-r*.95],[t,n-r*.82],[t+r*.6,n-r*.95],[t+r*.62,n-r*.1]],!0),e.fillStyle=S(i,-20),e.fillRect(t-r*.56,n-r*.36,r*1.12,r*.18)}function je(e,t,n){let r=x(23),i=n/.64;for(let a=.18*i;a<t-.2*i;a+=(.3+r()*.16)*i){let t=C([.04,.12,.2],r())*i,o=.13*i;e.fillStyle=`hsl(36 ${8+r()*14}% ${58+r()*30}%)`,e.fillRect(a-o,n-t,o*2,t),e.fillStyle=`rgba(0,0,0,0.25)`,e.fillRect(a+o*.55,n-t,o*.45,t);let s=C([[22,46,30],[16,40,20],[0,0,10],[30,40,52],[350,46,32],...I],r()),c=r();if(c<.5){let o=r()<.4?.3:.08;H(e,a-.03*i,n-t,.2*i,s,o),H(e,a+.03*i,n-t+2,.2*i,s,o)}else c<.85?V(e,a,n-t,.12*i,s):Ae(e,a,n-t,.13*i,s)}}var U=2048,W={columns:4,wide:512,high:64},G=[{name:`clothes`,paint:ke,from:832,high:256,metres:2},{name:`flowers`,paint:ve,from:1088,high:192,metres:1.28},{name:`leather`,paint:je,from:1280,high:128,metres:.64},{name:`bread`,paint:he,from:1408,high:128,metres:.64},{name:`bottles`,paint:_e,from:1536,high:128,metres:.44},{name:`books`,paint:ye,from:1664,high:128,metres:.44},{name:`jewels`,paint:M,from:1792,high:128,metres:.44},{name:`papers`,paint:De,from:1920,high:128,metres:.44}];function Me(){if(typeof document>`u`)return new t(new Uint8Array(4),1,1);let e=document.createElement(`canvas`),n=c.side<l.side?.5:1;e.width=e.height=U*n;let i=e.getContext(`2d`);i.scale(n,n),i.fillStyle=`#000`;let{columns:o,wide:s,high:u}=W;i.fillRect(0,0,U,Math.ceil((f.length+g.length)/o)*u),_(i,o,s,u).forEach((e,t)=>{let n=Math.round(e*255);i.fillStyle=`rgb(${n},${n},${n})`,i.fillRect(t%o*s,Math.floor(t/o)*u,4,4)});for(let{paint:e,from:t,high:n}of G)i.save(),i.beginPath(),i.rect(0,t+4,U,n-4),i.clip(),i.translate(0,t+4),e(i,U,n-4),i.restore();let d=new a(e);return d.premultiplyAlpha=!0,d.wrapS=r,d.anisotropy=8,d}var K=e=>Number.isInteger(e)?e.toFixed(1):String(+e.toFixed(6)),q=e=>{let{from:t,high:n,metres:r}=G.find(t=>t.name===e);return`vec3(${K(1-(t+n)/U)}, ${K(n/U)}, ${K(r)})`},J=`

const float TRADES = ${K(f.length)};
 
float showOf(float trade) {
	return ${ee.slice(0,-1).map((e,t)=>`trade < ${K(e)} ? ${K(t)} : `).join(``)}${K(u.length-1)};
}
 
float stallOf(float first, float id) {
	float k = mod(first + id * 5.0, ${K(m[0].count+m[1].count)});
	return k < ${K(m[0].count)} ? k + ${K(m[0].from)} : k + ${K(m[1].from-m[0].count)};
}
 
vec3 stripOf(float show) {
	return show < 0.5 ? ${q(`clothes`)} : show < 1.5 ? ${q(`leather`)}
		: show < 2.5 ? ${q(`bread`)} : show < 3.5 ? ${q(`bottles`)}
		: show < 4.5 ? ${q(`books`)} : show < 5.5 ? ${q(`jewels`)}
		: show < 6.5 ? ${q(`flowers`)} : ${q(`papers`)};
}
 
vec4 cutOut(vec2 g, vec3 strip) {
	if (g.y < 0.0 || g.y > strip.z * 0.965) return vec4(0.0);
	float scale = strip.y / strip.z;
	vec4 c = textureGrad(uSigns, vec2(g.x * scale, strip.x + g.y * scale), dFdx(vAt) * scale, dFdy(vAt) * scale);
	return vec4(pow(c.rgb / max(c.a, 0.02), vec3(2.2)), c.a);
}
 
vec4 paper(vec2 g, float which, float size) {
	if (abs(g.x) > 0.47 * size || abs(g.y) > 0.47 * size) return vec4(0.0);
	float scale = ${K(128/U)} / size;
	vec2 at = vec2((which + 0.5) * ${K(128/U)}, ${K(64/U)}) + g * vec2(-1.0, 1.0) * scale;
	vec4 c = textureGrad(uSigns, at, dFdx(vAt) * scale, dFdy(vAt) * scale);
	return vec4(pow(c.rgb / max(c.a, 0.02), vec3(2.2)), c.a);
}
 
float nameWide(float trade) {
	vec2 cell = vec2(mod(trade, ${K(W.columns)}), floor(trade / ${K(W.columns)}));
	
	vec2 at = vec2(cell.x * ${K(W.wide)} + 1.0, ${K(2046)} - cell.y * ${K(W.high)});
	return texelFetch(uSigns, ivec2(at * float(textureSize(uSigns, 0).x) / ${K(U)}), 0).r;
}
 
float letters(vec2 p, float trade, float high) {
	const float LONG = ${K(W.wide/W.high)};
	vec2 cell = vec2(mod(trade, ${K(W.columns)}), floor(trade / ${K(W.columns)}));
	vec2 at = p * vec2(-1.0, 1.0) / vec2(high * LONG, high) + 0.5;
	if (at.x < 0.015 || at.x > 0.985 || at.y < 0.03 || at.y > 0.97) return 0.0;
	vec2 size = vec2(${K(W.wide/U)}, ${K(W.high/U)});
	vec2 uv = vec2(cell.x + at.x, 0.0) * size + vec2(0.0, 1.0 - (cell.y + 1.0 - at.y) * size.y);
	vec2 step_ = size / vec2(high * LONG, high);
	return textureGrad(uSigns, uv, dFdx(vAt) * step_, dFdy(vAt) * step_).r;
}

 
vec3 shopAt(float c, float units, float seed, float shift) {
	float b = floor((c + shift) / 4.0), i = c + shift - b * 4.0;
	vec3 wall = step(dice(seed, b, 29.0), vec3(0.42, 0.5, 0.42));
	float from = i > 2.5 && wall.z > 0.5 ? 3.0 : i > 1.5 && wall.y > 0.5 ? 2.0 : i > 0.5 && wall.x > 0.5 ? 1.0 : 0.0;
	float to = i < 0.5 && wall.x > 0.5 ? 1.0 : i < 1.5 && wall.y > 0.5 ? 2.0 : i < 2.5 && wall.z > 0.5 ? 3.0 : 4.0;
	float start = b * 4.0 - shift;
	return vec3(max(start + from, 0.0), min(start + to, units), b * 4.0 + from);
}

 
vec4 goods(vec2 g, float show, vec3 d) {
	if (show > 6.5) return vec4(0.0);
	vec3 strip = stripOf(show);
	float along = g.x + d.x * 97.0;
	if (show < 0.5) {
		
		vec3 t = d.yzx;
		float skirt = t.y > 0.5 ? 1.0 : 0.0;
		along = mod(along, 8.0) + skirt * 8.0;
	}
	if (show > 5.5) return cutOut(vec2(along, g.y), strip);
	
	bool broad = show < 2.5;
	float every = show < 0.5 ? 9.0 : broad ? 0.72 : 0.46;
	float foot = show < 0.5 ? 0.0 : broad ? 0.35 : show > 4.5 ? 0.55 : 0.1;
	float level = floor((g.y - foot) / every);
	if (level < 0.0 || level > (broad || show > 4.5 ? 1.5 : 3.5)) return vec4(0.0);
	
	vec3 group = dice(floor(g.x / 1.45 + d.y), d.z * 999.0, 5.0);
	if (group.x > (show < 0.5 ? 0.86 : 0.72) || level > 0.5 + group.y * 3.4) return vec4(0.0);
	float y = g.y - foot - level * every;
	vec4 ware = cutOut(vec2(along + level * 3.37, y - 0.02), strip);
	if (show < 0.5) return ware;
	float board = band(y, -0.1, 0.024, fPx.y);
	vec3 plank = d.z < 0.4 ? vec3(0.6, 0.58, 0.54) : d.z < 0.75 ? vec3(0.3, 0.19, 0.11) : vec3(0.08);
	return mix(ware, vec4(plank, 1.0), board);
}

 
vec3 hall(vec2 q, vec4 size, float show, vec3 d) {
	vec2 side = vec2(fRay.x > 0.0 ? size.x : -size.x, fRay.y > 0.0 ? size.z : size.y);
	vec2 t = abs((side - q) / fRay);
	float z = min(min(t.x, t.y), size.w);
	vec3 at = vec3(q + fRay * z, z);
	vec3 tone = d.x < 0.55 ? vec3(0.74, 0.71, 0.65) : d.x < 0.8 ? vec3(0.42, 0.3, 0.2) : vec3(0.2, 0.22, 0.24);
	float soft = max(fPx.x, fPx.y) * 3.0;
	float lamps = 0.0;
	if (t.y < min(t.x, size.w)) {
		if (fRay.y > 0.0) {
			tone = vec3(0.55);
			lamps = 1.0 - smoothstep(0.05, 0.09 + soft, length((fract(at.xz / vec2(1.4, 1.1)) - 0.5) * 1.25));
		} else tone = d.y < 0.5 ? vec3(0.34, 0.24, 0.15) : vec3(0.4, 0.39, 0.37);
	} else if (show < 6.5) {
		float along = t.x < size.w ? at.z + 31.0 : at.x;
		vec4 ware = goods(vec2(along + 5.3, at.y - 0.25), show, d.yzx);
		tone = mix(tone, ware.rgb, ware.a * 0.9);
	} else tone = mix(tone, vec3(0.22, 0.12, 0.07), step(at.y, 1.5) * 0.85);
	
	
	float pools = 0.4 * smoothstep(0.1, 0.9, size.z - at.y) * mix(0.3, 1.0, smoothstep(0.0, 0.5, at.y - size.y));
	float light = 0.3 + 0.8 * exp(-abs(at.y - size.z + 0.6) * 0.5) * (0.6 + pools * cos(at.x * 4.488) * cos(at.z * 5.712));
	return tone * light * (1.0 - 0.06 * z) + lamps * 5.0;
}

 
vec4 tables(vec2 g, vec3 d) {
	float n = floor(g.x / 1.9);
	vec3 a = dice(n, d.x * 999.0, 9.0);
	vec2 p = vec2(g.x - (n + 0.5) * 1.9 - (a.x - 0.5) * 0.3, g.y);
	float side = abs(p.x);
	float back = band(side, 0.5, 0.9, fPx.x) * band(p.y, 0.46, 0.92, fPx.y) * (0.45 + 0.55 * bars(p.x, 0.09, 0.024, fPx.x));
	float chair = max(back, band(side, 0.5, 0.9, fPx.x) * band(p.y, 0.42, 0.47, fPx.y));
	chair = max(chair, max(band(abs(side - 0.53), -1.0, 0.018, fPx.x), band(abs(side - 0.87), -1.0, 0.018, fPx.x)) * band(p.y, 0.0, 0.46, fPx.y));
	vec4 c = vec4(0.17, 0.09, 0.045, chair);
	float cloth = band(side, -1.0, 0.44, fPx.x) * band(p.y, d.y < 0.6 ? 0.5 : 0.7, 0.75, fPx.y);
	c = mix(c, vec4(d.y < 0.6 ? vec3(0.8, 0.78, 0.73) : vec3(0.4, 0.26, 0.15), 1.0), cloth);
	c = mix(c, vec4(0.12, 0.07, 0.04, 1.0), band(abs(side - 0.36), -1.0, 0.03, fPx.x) * band(p.y, 0.0, 0.5, fPx.y));
	
	float small = max(band(abs(p.x - 0.18), -1.0, 0.03, fPx.x) * band(p.y, 0.75, 0.9, fPx.y),
		band(abs(p.x + 0.08), -1.0, 0.045, fPx.x) * band(p.y, 0.75, 0.86, fPx.y));
	c = mix(c, vec4(0.5, 0.48, 0.4, 1.0), small * 0.8);
	float shade_ = band(side, -1.0, 0.08 + (2.12 - p.y) * 0.5, fPx.x) * band(p.y, 1.88, 2.1, fPx.y);
	float cord = band(side, -1.0, 0.008, fPx.x) * step(2.1, p.y);
	c = mix(c, vec4(vec3(0.05), 1.0), cord);
	return mix(c, vec4(d.z < 0.5 ? vec3(1.9, 1.5, 1.0) : vec3(0.12, 0.2, 0.13), 1.0), shade_);
}

 
vec3 display(vec2 q, float along, vec4 size, vec3 d, float show, float lit, out vec3 glow) {
	vec3 lamp = mix(lampOf(0.62 + d.x * 0.34), vec3(1.0, 0.95, 0.89), 0.6);
	vec3 far = hall(q, size, show, d) * lamp * lit * 1.7;
	float deep = 0.35 + 0.3 * d.y;
	vec2 g = q + fRay * deep;
	vec2 b = q + fRay * (deep + 0.55);
	float stage = size.y + 0.1;
	float spots = 0.45 + 0.75 * pow(0.5 + 0.5 * cos((b.x + along - q.x) * 3.1 + d.x * 6.0), 2.0) * smoothstep(size.y, size.z, b.y);
	vec3 back = vec3(0.0);
	if (d.z < 0.42 && (show < 2.5 || abs(show - 5.0) < 0.5)) {
		
		vec3 cloth = d.x < 0.5 ? vec3(0.62, 0.59, 0.53) : d.x < 0.75 ? vec3(0.25, 0.29, 0.31) : vec3(0.36, 0.16, 0.12);
		float on = 1.0 - smoothstep(size.z - 0.75, size.z - 0.72, b.y);
		far = mix(far, cloth * lamp * lit * spots, on);
		back = cloth * 0.12 * on;
	}
	vec4 ware = show > 6.5 ? tables(vec2(b.x + along - q.x, b.y - 0.1), d) : goods(vec2(g.x + along - q.x, g.y - stage), show, d);
	glow = mix(far, ware.rgb * lamp * lit * (0.7 + 0.7 * spots), ware.a);
	back = mix(back, ware.rgb * 0.3, ware.a);
	float base = band(g.y, size.y - 2.0, stage, fPx.y);
	glow = mix(glow, vec3(0.42, 0.38, 0.32) * lamp * lit * 0.5, base);
	return mix(back, vec3(0.2), base);
}

 
vec4 stuck(vec2 p, vec3 d, vec3 e, bool door) {
	vec4 a = vec4(0.0);
	if (door) a = paper(p - vec2(0.12, 1.42), 1.0 + floor(d.x * 2.0), 0.3);
	else {
		a = paper(p - vec2(-0.95, 1.5), 0.0, 0.36);
		vec4 more = d.y < 0.45 ? paper(p - vec2(1.35 + d.z, 1.25), 5.0 + floor(e.y * 7.0), 0.78) : vec4(0.0);
		a = mix(a, more, more.a);
	}
	return a;
}

 
float entrance(vec2 p, float top, vec3 stone, vec3 bar, out vec2 q) {
	const float IN = 0.45, WIDE = 0.68;
	q = p + fRay * IN;
	if (abs(q.x) > WIDE || q.y > top || q.y < 0.0) {
		
		fTone = q.y < 0.0 ? vec3(0.3, 0.29, 0.27) : stone * 0.8 + 0.03;
		fLean = abs(q.x) > WIDE ? vec2(-3.0 * sign(q.x), 0.0) : vec2(0.0);
		fSky *= 0.6;
		fSun *= 0.25;
		return 0.0;
	}
	float leaf = min(top - 0.1, 2.25);
	float wood = 1.0 - box(q - vec2(0.0, leaf * 0.5), vec2(WIDE - 0.09, leaf * 0.5 - 0.02));
	wood = max(wood * (1.0 - box(q - vec2(0.0, (leaf + top) * 0.5), vec2(WIDE - 0.07, (top - leaf) * 0.5 - 0.05))),
		band(q.y, -1.0, 0.16, fPx.y));
	float grip = band(abs(q.x - 0.46), -1.0, 0.017, fPx.x) * band(q.y, 0.8, 1.45, fPx.y);
	fTone = mix(fTone, mix(bar, vec3(0.55), grip), max(wood, grip));
	fRough = 0.4;
	fSky *= 0.6;
	fSun *= 0.3;
	return 1.0 - max(wood, grip);
}

 
void sign_(vec2 p, vec2 h, float sells, vec3 d, vec3 stone, float day) {
	float share = nameWide(sells);
	float high = min(0.62 + 0.2 * d.z, 2.0 * h.x * 0.84 / max(share * 8.0, 0.5));
	
	float kind = h.x > 5.2 && d.x < 0.36 ? 0.36 + d.x : d.x;
	bool bright = dot(stone, vec3(0.33)) > 0.16;
	vec3 board = d.y < 0.3 ? vec3(0.165, 0.165, 0.172) : d.y < 0.5 ? vec3(0.62, 0.58, 0.5)
		: d.y < 0.64 ? vec3(0.08, 0.16, 0.12) : d.y < 0.78 ? vec3(0.3, 0.06, 0.05) : vec3(0.08, 0.12, 0.25);
	vec3 ink = d.y >= 0.3 && d.y < 0.5 ? vec3(0.03) : d.z < 0.4 ? vec3(0.72, 0.5, 0.2) : vec3(0.85);
	float on = box(p, h), lit = 0.0;
	if (kind >= 0.36 && kind < 0.74) {
		
		on = 0.0;
		ink = !bright ? vec3(0.78, 0.74, 0.66) : d.z < 0.6 ? vec3(0.035, 0.03, 0.028) : vec3(0.3, 0.17, 0.07);
		float dark = letters(p + vec2(0.03 * sign(fSunAt.x), 0.035), sells, high);
		fSun *= 1.0 - 0.85 * dark;
		fTone *= 1.0 - 0.16 * dark;
		lit = d.z > 0.7 ? 0.5 : 0.0;
	} else if (kind >= 0.74 && kind < 0.88) {
		board = vec3(0.17, 0.17, 0.178);
		ink = d.y < 0.6 ? vec3(0.95, 0.93, 0.88) : d.y < 0.8 ? vec3(0.9, 0.12, 0.06) : vec3(0.1, 0.35, 0.9);
		lit = 1.0;
	} else if (kind >= 0.88) {
		on = box(p, vec2(share * high * 4.0 + 0.3, h.y));
		board = d.y < 0.6 ? vec3(0.86, 0.85, 0.8) : vec3(0.05, 0.22, 0.4);
		ink = d.y < 0.6 ? vec3(0.02, 0.05, 0.12) : vec3(0.9);
		fGlow += board * on * (0.16 * day + 0.7 * uNight);
	}
	
	float rim = on * (1.0 - box(p, h - 0.025));
	fTone = mix(fTone, board * (1.0 + 0.8 * rim), on);
	fLean.y = mix(fLean.y, sign(p.y) * 0.7 * rim, on);
	fRough = mix(fRough, 0.42, on);
	fSky = mix(fSky, max(fSky, 0.95), on);
	float letter = letters(p, sells, high);
	fTone = mix(fTone, ink, letter);
	fRough = mix(fRough, 0.35, letter);
	fGlow += letter * ink * lit * (0.55 * day + 1.7 * uNight);
	
	if (lit < 0.25) fGlow += (on * 0.55 + letter * (1.0 - on)) * fTone * lampOf(0.7) * uNight * (0.35 + 0.9 * smoothstep(-h.y, h.y, p.y));
	
	fGlass = max(fGlass, 0.28 * on * (1.0 - letter));
}

 
float gateWide() {
	bool none = (int(vKind.w + 0.5) & 16) != 0;
	return !none && vKind.x < 5.5 && abs(vKind.x - 4.0) > 0.5 && vRows.y > 0.5 && vSize.x > 7.0 ? 1.8 : 0.0;
}
 
float standWide() { return vKind.x < 1.5 ? 0.26 : gateWide() > 0.0 ? 0.13 : 0.0; }

 
vec3 frontOf(float make, vec3 d, float reach, float all, float v, float ground) {
	vec3 stone = d.x < 0.42 ? fTone : d.x < 0.78 ? vec3(0.42, 0.39, 0.34) : d.x < 0.92 ? vec3(0.27, 0.25, 0.22) : vec3(0.2, 0.19, 0.18);
	if (make > 1.5) stone = d.x < 0.22 ? vec3(0.09, 0.165, 0.125) : d.x < 0.4 ? vec3(0.09, 0.125, 0.2)
		: d.x < 0.55 ? vec3(0.24, 0.065, 0.055) : d.x < 0.75 ? vec3(0.18, 0.18, 0.187) : vec3(0.5, 0.49, 0.45);
	else if (make > 0.5 && d.x >= 0.42) stone = d.x < 0.6 && reach < 6.0 ? vec3(0.185, 0.188, 0.196) : d.x < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.2, 0.19, 0.17);
	vec4 g = texture2D(uGrain, vAt * 0.6);
	vec4 far = texture2D(uGrain, vAt * vec2(0.19, 0.07) + d.yz);
	
	float dust = 0.05 + 0.1 * far.b * g.a + 0.3 * (0.35 + 0.65 * g.a) * exp(-max(v, 0.0) * 2.6);
	stone = mix(stone, vec3(0.31, 0.29, 0.26), make > 0.5 || d.x >= 0.42 ? dust : 0.0);
	fTone = mix(fTone, stone * (0.92 + 0.1 * g.a + 0.08 * g.r), all);
	fRough = mix(fRough, make > 0.5 ? 0.42 : d.x < 0.42 ? 0.9 : 0.5, all);
	if (make > 1.5) {
		
		ledge(v, ground - 0.24, 0.1, 0.12, stone * 1.3 + 0.01, all);
		ledge(v, ground - 0.99, 0.06, 0.05, stone * 1.2 + 0.01, all);
	}
	return stone;
}

 
void houseDoor(float x, float v, float inward, float ground, float seed, vec3 house) {
	door(vec2(x, v), vec2(0.53, min(ground - 0.9, 2.95) * 0.5), dice(seed, 5.0, 23.0), house);
	vec2 p = vec2(x - inward * 0.86, v - 1.42);
	float on = box(p, vec2(0.065, 0.15));
	float knobs = bars(p.y, 0.05, 0.011, fPx.y) * band(abs(p.x - 0.03), -1.0, 0.012, fPx.x);
	fTone = mix(fTone, mix(house.x < 0.5 ? vec3(0.42, 0.32, 0.15) : vec3(0.45), vec3(0.08), knobs), on);
	fRough = mix(fRough, 0.35, on);
	fTone = mix(fTone, vec3(0.4, 0.38, 0.35), band(v, -9.0, 0.13, fPx.y) * band(abs(x), -1.0, 0.74, fPx.x));
}

 
float vault(vec2 p, float hx, float top, float bow) {
	if (bow <= 0.0 || p.y < top - bow) return 1.0;
	vec2 q = vec2(p.x / hx, (p.y - top + bow) / bow);
	return clamp((1.0 - length(q)) * bow / max(fPx.x, fPx.y) + 0.5, 0.0, 1.0);
}

 
void banded(vec2 p, float hx, float top, float bow, vec3 stone) {
	float ring = vault(p, hx + 0.16, top + 0.1, bow + 0.08);
	ring *= band(p.x, -hx - 0.16, hx + 0.16, fPx.x) * band(p.y, 0.5, top + 0.1, fPx.y);
	fTone = mix(fTone, stone * 1.08 + 0.01, ring);
	fLean *= 1.0 - ring;
}

 
float framed(vec2 q, vec4 size, float make, vec3 stone, vec3 bar, vec2 own) {
	float hx = size.x, low = size.y, top = size.z, bow = size.w;
	float inner = band(q.x, -hx, hx, fPx.x) * band(q.y, low, top - 0.03, fPx.y) * vault(q, hx, top - 0.03, bow);
	float every = hx * 2.0 / max(floor(hx * 2.0 / 1.5 + 0.5), 1.0);
	float metal = bars(q.x + hx, every, 0.026, fPx.x);
	if (make > 1.5) metal = max(metal, band(abs(q.y - top + 0.62), -1.0, 0.03, fPx.y));
	metal = max(metal, 1.0 - box(q - vec2(0.0, (low + top) * 0.5), vec2(hx, (top - low) * 0.5) - 0.05));
	metal = max(metal, 1.0 - vault(q, hx - 0.06, top - 0.09, bow));
	
	fTone = mix(q.y < low ? stone * 0.85 : bar * 0.6 + 0.02, bar, metal * inner);
	fLean = vec2(0.0);
	fSun *= 0.35;
	fSky *= 0.7;
	fRough = 0.4;
	gWave = 0.003;
	vec3 tip = dice(floor((q.x + hx) / every) + own.x * 7.0, own.y, 3.0) - 0.5;
	gTip = tip.xy * vec2(0.03, 0.018) + (fract((q.x + hx) / every) - 0.5) * vec2(0.005, 0.0);
	return inner * (1.0 - metal);
}

 
void shops(float u, float v, float len, float ground, float seed, vec3 house) {
	float gate_ = gateWide();
	if (gate_ > 0.0) {
		bool first = house.y < 0.5;
		float x = u - (first ? 0.3 + gate_ * 0.5 : len - 0.3 - gate_ * 0.5);
		if (abs(x) < gate_ * 0.5) {
			houseDoor(x, v, first ? 1.0 : -1.0, ground, seed, house);
			return;
		}
		len -= gate_;
		if (first) u -= gate_;
	}
	
	if (len < 2.6) return;
	float units = max(floor((len - 0.6) / (3.7 + house.x * 1.3) + 0.5), 1.0);
	float wide = (len - 0.6) / units;
	float c = clamp(floor((u - 0.3) / wide), 0.0, units - 1.0);
	vec3 shop = shopAt(c, units, seed, floor(house.y * 4.0) + float(int(vKind.w + 0.5) >> 5) * 4.0);
	
	float step_ = 6.0 * (1.0 + floor(house.x * 6.0)) + (house.y < 0.5 ? 1.0 : -1.0);
	float first = floor(house.z * TRADES);
	float sells = vKind.x > 6.5 ? stallOf(first, shop.z) : mod(first + shop.z * step_, TRADES);
	float show = showOf(sells);
	vec3 d = dice(seed, shop.z, 31.0), e = dice(seed, shop.z, 37.0);
	float make = d.y < 0.46 ? 0.0 : d.y < 0.78 ? 1.0 : 2.0;
	float stand = standWide(), count = shop.y - shop.x;
	float mid = 0.3 + (shop.x + shop.y) * 0.5 * wide, reach = count * 0.5 * wide - stand;
	float each = 2.0 * reach / count, start = mid - reach;
	c = clamp(floor((u - start) / each), 0.0, count - 1.0);
	vec2 door = vec2(u - start - (min(floor(e.x * count), count - 1.0) + 0.5) * each, v);
	vec2 p = vec2(make > 0.5 && make < 1.5 ? u - mid : u - start - (c + 0.5) * each, v);
	float hx = (make > 0.5 && make < 1.5 ? reach : each * 0.5) - (make > 1.5 ? 0.17 : 0.27);
	float top = ground - 1.0;
	float all = band(v, -9.0, ground - 0.12, fPx.y) * (stand > 0.0 ? band(abs(u - mid), -1.0, reach, fPx.x) : 1.0);
	vec3 stone = frontOf(make, d, reach, all, v, ground);
	vec3 bar = e.y < 0.5 ? vec3(0.13) : e.y < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.36, 0.28, 0.16);
	if (make > 1.5) bar = stone;
	bool niche = abs(door.x) < 0.68;
	float low = niche && abs(p.x) < 0.62 ? 0.04 : 0.45;
	if (make > 0.5 && make < 1.5) low *= 0.25;
	
	float bow = vKind.x < 1.5 && make < 0.5 && d.x < 0.78 && house.x > 0.4 ? min(hx * 0.62, 0.95) : 0.0;
	if (bow > 0.0) banded(p, hx, top, bow, stone);
	float open = band(p.x, -hx, hx, fPx.x) * band(v, 0.02, top, fPx.y) * vault(p, hx, top, bow);
	float hour = mod(uHour + 24.0, 24.0);
	float trade = step(8.0, hour) * step(hour, 20.0);
	float day = 1.0 - uNight;
	if (open > 0.0) {
		
		float lit = max(trade * mix(0.4 + 0.42 * e.z, 0.32 + 0.5 * e.z, uNight), uNight * mix(0.55 * step(e.z, 0.75), 1.0, trade));
		vec3 plain = fTone;
		float rough = fRough;
		vec2 q = p + fRay * 0.18;
		float glass;
		vec4 stick = vec4(0.0);
		if (niche) {
			vec2 r;
			glass = entrance(door, bow > 0.0 ? min(top - bow, 2.7) : top, stone, bar, r);
			q = r + p - door;
			stick = stuck(r, d, e, true);
		} else {
			glass = framed(q, vec4(hx, low, top, bow), make, stone, bar, vec2(shop.z, seed));
			stick = stuck(door + fRay * 0.17, d, e, false);
		}
		if (glass > 0.0) {
			vec3 light;
			vec3 inside = display(q, u + q.x - p.x, vec4(reach * 1.6, 0.35 * step(0.2, low), ground - 0.55, 6.5), e, show, lit, light);
			fTone = mix(fTone, mix(inside, stick.rgb, stick.a), glass);
			fGlow += (light * (1.0 - stick.a) + stick.rgb * stick.a * lit * 0.15) * glass;
			fGlass = glass * (1.0 - 0.8 * stick.a);
			fRough = mix(fRough, 0.04, glass);
			fSky = mix(fSky, 0.9, glass * stick.a);
		}
		fTone = mix(plain, fTone, open);
		fRough = mix(rough, fRough, open);
		fGlass *= open;
		fGlow *= open;
	} else fGlass = 0.0;
	if (make > 1.5) fGlass = max(fGlass, 0.28 * all * (1.0 - open));
	hx = reach - 0.22 + stand * 0.6;
	sign_(vec2(u - mid, v - ground + 0.6), vec2(hx + 0.1, 0.29), sells, vec3(d.z, e.yz), stone, day * trade);
}

 
void shopsFar(float v, float ground, float k, vec3 plain) {
	float on = band(v, 0.4, ground - 1.0, fPx.y);
	fTone = mix(fTone, mix(plain, vec3(0.08), on * 0.62), k);
	fGlass = mix(fGlass, on * 0.6, k);
	fGlow = mix(fGlow, vec3(1.0, 0.72, 0.42) * on * 0.3 * uNight, k);
	fRough = mix(fRough, 0.5, k);
}
`,Ne=`
 
float shadeUp(float tall, float gap, vec3 sun) {
	return tall - gap * max(sun.y, 0.0) / max(abs(sun.z), 0.004);
}

 
float paved(float tall, float gap, vec3 sun) {
	return clamp(1.0 - tall * abs(sun.z) / max(gap * sun.y, 1e-4), 0.0, 1.0);
}
`,Y=`
vec3 gTrim;
 
float gEnd = 9.0;

 
void ledge(float v, float at, float high, float out_, vec3 tone, float mask) {
	float b = band(v, at, at + high, fPx.y) * mask;
	float t = clamp((v - at) / high, 0.0, 1.0);
	float fine = 1.0 - smoothstep(high * 0.25, high, fPx.y);
	float below = max(at - v, 0.0);
	float near = (1.0 - b) * mask * step(v, at + high * 0.5);
	fSun *= mix(1.0, under(at - v, out_, fPx.y), near);
	float whole = smoothstep(0.0, 0.05 + below, gEnd);
	fSky *= 1.0 - 0.4 * near * whole * exp(-below / (out_ + 0.02)) * fine;
	fTone = mix(fTone, tone, b);
	fLean.y = mix(fLean.y, (t > 0.72 ? 1.3 : t < 0.4 ? -1.1 : 0.0) * fine, b);
	fSun = mix(fSun, 1.0, b);
}

 
void joints(float u, float v, float wide, float high, float deep) {
	float row = floor(v / high);
	float shift = mod(row, 2.0) * 0.5 * wide;
	float half_ = 0.014;
	float lying = bars(v, high, half_, fPx.y);
	float upright = bars(u + shift, wide, half_, fPx.x);
	fTone *= 1.0 - deep * max(lying, upright);
	float fine = 1.0 - smoothstep(0.02, 0.05, fPx.y);
	float t = fract(v / high);
	fLean.y += fine * 0.5 * (smoothstep(0.93, 0.965, t) - 1.0 + smoothstep(0.035, 0.07, t));
	vec3 d = dice(floor((u + shift) / wide), row, 91.0);
	fTone *= 1.0 + (d.x - 0.5) * 0.12 * (1.0 - smoothstep(0.15, 0.5, fPx.x));
}

void bricks(float u, float v) {
	const float high = 0.078;
	float row = floor(v / high);
	float shift = mod(row, 2.0) * 0.125;
	float mortar = max(bars(v, high, 0.006, fPx.y), bars(u + shift, 0.25, 0.005, fPx.x));
	float fine = 1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y));
	vec3 d = dice(floor((u + shift) / 0.25 + 0.5), floor(v / high + 0.5), 17.0);
	fTone *= 1.0 + (d.x - 0.5) * 0.5 * fine;
	fTone = mix(fTone, vec3(0.42, 0.39, 0.35), mortar * 0.8);
}

 
void weather(float u, float v, float high, vec3 house) {
	vec4 far = texture2D(uGrain, vec2(u, v) * 0.031 + house.xy);
	vec4 near = texture2D(uGrain, vec2(u * 0.83 + v * 0.31, v * 0.83 - u * 0.31) * 0.47 + house.yz);
	vec4 run = texture2D(uGrain, vec2(u * 0.13 + house.z + 0.004 * near.g, v * 0.021 + house.x));
	float soft = 1.0 - smoothstep(0.03, 0.12, max(fPx.x, fPx.y));
	fTone *= 1.0 + (far.g - 0.5) * 0.1 + (near.a - 0.5) * 0.045 * soft;
	
	vec2 at = vec2(u, v) / vec2(5.3, 2.7) + house.zy * 7.0;
	vec3 coat = dice(floor(at.x), floor(at.y), house.x * 900.0);
	vec2 in_ = abs(fract(at) - 0.5 + (coat.yz - 0.5) * 0.3) - 0.16 - 0.16 * coat.zy;
	float patch_ = clamp(0.5 - max(in_.x * 5.3, in_.y * 2.7) / max(fPx.x + fPx.y, 0.02), 0.0, 1.0);
	fTone *= 1.0 + patch_ * step(coat.x, 0.16) * (coat.y - 0.55) * 0.13;
	
	float fall = smoothstep(high - 7.0, high - 1.2, v) * (1.0 - 0.8 * smoothstep(high - 1.0, high - 0.5, v)) * smoothstep(6.0, 12.0, high);
	fTone *= 1.0 - vec3(0.15, 0.16, 0.17) * smoothstep(0.5, 0.86, run.b) * fall;
	
	float foot = 1.0 - smoothstep(0.05, 0.35 + 1.5 * far.a * near.a, v);
	fTone *= mix(vec3(1.0), vec3(0.62, 0.59, 0.55), foot * 0.8);
	fTone *= 1.0 - 0.07 * (1.0 - smoothstep(0.4, 3.4, v));
	fSky *= 0.72 + 0.28 * smoothstep(-0.1, 1.6, v);
	
	float close = 1.0 - smoothstep(0.0025, 0.009, max(fPx.x, fPx.y));
	fLean += (near.ga - 0.5) * 0.05 * soft;
	if (close > 0.0) {
		vec4 sand = texture2D(uGrain, vec2(u, v) * 1.37 + house.zx);
		vec4 fine = texture2D(uGrain, vec2(v, -u) * 3.1);
		fLean += (vec2(sand.r, fine.r) - 0.5) * 0.42 * close;
		fTone *= 1.0 + (sand.r + fine.r - 1.0) * 0.16 * close;
	}
}

 
void shell(vec2 p, vec2 h, float tall) {
	vec2 size = vec2(h.x + 0.1, tall), q = vec2(p.x, p.y - h.y - 0.2) / size;
	if (q.y < -0.1 || q.y > 1.2) return;
	float r = length(q), px = max(fPx.x / size.x, fPx.y / size.y);
	float up = band(q.y, 0.0, 9.0, fPx.y / size.y);
	float fine = 1.0 - smoothstep(0.015, 0.05, max(fPx.x, fPx.y));
	float turn = atan(q.x, q.y + 0.25) * 13.0;
	float field = band(r, -1.0, 0.83, px) * up, rim = band(r, 0.83, 1.0, px) * up;
	fTone = mix(fTone, gTrim * (0.84 + 0.13 * cos(turn) * fine), field);
	fTone = mix(fTone, gTrim, rim);
	fLean = mix(fLean, vec2(sin(turn) * 0.7, -0.35) * fine, field);
	fLean += normalize(q + 1e-4) * rim * fine * (r > 0.92 ? 0.8 : -0.7);
	
	fSun *= 1.0 - 0.7 * band(r, 0.68, 0.83, 0.06) * up * step(0.0, fSunAt.z);
	fSky *= 1.0 - 0.3 * band(r, 0.6, 0.83, 0.15) * up;
}

 
float framing(float kind, float chance) {
	return kind < 0.5 ? 0.17 : kind < 1.5 ? 0.12 : chance < 0.3 ? 0.15 : 0.07;
}

 
void surround(vec2 p, vec2 h, float kind, float storey, float column, vec3 house) {
	float d = max(abs(p.x) - h.x, abs(p.y) - h.y);
	float fine = 1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y));
	float wide = framing(kind, house.x), on = box(p, h + wide);
	if (kind > 1.5 && storey > 0.5 && house.x > 0.6) {
		
		
		float stripe = band(abs(p.x), -1.0, h.x + wide, fPx.x);
		stripe *= p.y > 0.0 ? step(storey, vRows.y - 0.5) : step(1.5, storey);
		fTone = mix(fTone, fTone * (house.z < 0.5 ? 0.8 : 1.12) + (house.z < 0.5 ? 0.0 : 0.03), stripe);
	}
	
	fTone = mix(fTone, gTrim, on * (kind < 1.5 || wide > 0.1 ? 1.0 : 0.55));
	fLean *= 1.0 - on;
	if (kind < 0.5) {
		
		vec2 way = abs(p.x) - h.x > abs(p.y) - h.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
		float step_ = band(d, 0.135, 0.175, 0.01) - band(d, 0.05, 0.08, 0.01);
		fLean += way * step_ * 0.9 * fine * on;
	}
	if (kind < 0.5 && gJoin.y < 0.6 && storey > 0.5) {
		
		vec2 f = p + vec2(0.0, h.y + 0.4);
		vec2 in_ = abs(f) - vec2(h.x * 0.94, 0.17);
		float e = max(in_.x, in_.y);
		float rim = band(e, -0.05, 0.0, max(fPx.x, fPx.y));
		vec2 side_ = in_.x > in_.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y));
		fTone = mix(fTone, gTrim * 0.95, band(e, -9.0, 0.0, max(fPx.x, fPx.y)) * 0.4);
		fTone *= 1.0 - 0.18 * rim;
		fLean -= side_ * rim * 0.9 * fine;
	}
	
	float down = -h.y - p.y;
	vec4 soot = texture2D(uGrain, vec2(p.x * 0.31 + column * 0.37, p.y * 0.04 + storey * 0.21));
	vec3 age = dice(column, storey, 13.0 + house.z * 9.0);
	float ends = exp(-pow((abs(p.x) - h.x - 0.1) / (0.08 + 0.08 * soot.g), 2.0));
	float side = 1.0 - smoothstep(h.x - 0.25, h.x + 0.12, abs(p.x));
	float stain = exp(-max(down, 0.0) * (1.6 + 2.6 * soot.g + 2.0 * age.y)) * step(0.0, down);
	fTone *= 1.0 - stain * age.x * (0.2 * smoothstep(0.4, 0.85, soot.b) * side + 0.13 * ends * step(age.z, 0.7));
	float sill = band(abs(p.x), -1.0, h.x + (kind < 1.5 ? 0.2 : 0.08), fPx.x);
	gEnd = h.x + (kind < 1.5 ? 0.2 : 0.08) - abs(p.x);
	ledge(p.y, -h.y - 0.1, 0.1, 0.12, gTrim * 0.94, sill * step(p.y, 0.0));
	gEnd = 9.0;
	if (kind > 0.5) return;
	float hood = abs(gPair) < 0.5 ? band(abs(p.x), -1.0, h.x + 0.3, fPx.x) : band(p.x * gPair, -h.x - 0.3, 9.0, fPx.x);
	float tall = storey > 0.5 && storey < 1.5 ? shellHigh(h.y) : 0.0;
	if (tall > 0.0) {
		shell(p, h, tall);
		return;
	}
	bool noble = storey < 1.5 || (house.y > 0.6 && storey < 2.5);
	if (noble) {
		
		float up = p.y - h.y - 0.44;
		float line = mod(column, 2.0) < 0.5 || house.z < 0.35
			? 0.42 * (1.0 - abs(p.x) / (h.x + 0.3))
			: sqrt(max(1.0 - pow(p.x / (h.x + 0.36), 2.0), 0.0)) * 0.62 - 0.27;
		if (house.x > 0.3 && grand(column) > 0.5) {
			float field = band(up, 0.0, line, fPx.y) * hood;
			fTone = mix(fTone, gTrim * 0.86, field);
			float rim = band(up, line - 0.09, line, fPx.y) * hood;
			fTone = mix(fTone, gTrim, rim);
			fLean.y += rim * fine * 0.9;
			fSun *= 1.0 - 0.6 * band(up, line - 0.2, line - 0.09, 0.03) * hood * step(0.0, fSunAt.z);
		}
		ledge(p.y, h.y + 0.34, 0.12, 0.2, gTrim, hood * step(0.0, p.y));
	} else ledge(p.y, h.y + 0.2, 0.09, 0.1, gTrim, hood * step(0.0, p.y) * step(0.4, house.y));
}

 
vec3 shutterPaint(float d) {
	return d < 0.5 ? vec3(0.045, 0.085, 0.06) : d < 0.7 ? vec3(0.11, 0.06, 0.035)
		: d < 0.86 ? vec3(0.13, 0.16, 0.18) : vec3(0.36, 0.34, 0.29);
}

 
void shutters(vec2 p, vec2 h) {
	float half_ = h.x * 0.5;
	if (!gShutters || vSize.w * 0.5 - h.x * 2.0 < 0.12) return;
	vec2 q = vec2(abs(p.x) - h.x - half_ - 0.03, p.y);
	float on = box(q, vec2(half_, h.y));
	float fine = 1.0 - smoothstep(0.015, 0.04, fPx.y);
	float frame = max(1.0 - box(q, vec2(half_ - 0.055, h.y - 0.06)), band(abs(q.y), -1.0, 0.035, fPx.y));
	float t = fract(p.y / 0.055);
	vec3 paint = shutterPaint(gJoin.x) * (1.0 - (1.0 - frame) * mix(0.3, 0.62 * smoothstep(0.55, 1.0, t), fine));
	
	vec2 s = q + vec2(sign(p.x), 1.0) * fSunAt.xy / max(fSunAt.z, 0.2) * 0.04;
	fSun *= 1.0 - 0.8 * box(s, vec2(half_, h.y)) * (1.0 - on);
	fTone = mix(fTone, paint, on);
	fLean = mix(fLean, vec2(0.0, (1.0 - frame) * fine * -0.5), on);
	fRough = mix(fRough, 0.6, on);
}

 
void door(vec2 p, vec2 h, vec3 d, vec3 house) {
	p.y -= h.y;
	float arch = step(0.45, house.x);
	float frame = hole(p, h + vec2(0.2), arch);
	fTone = mix(fTone, gTrim * 0.92, frame);
	fLean *= 1.0 - frame;
	fSun = mix(fSun, 1.0, frame);
	float open = hole(p, h, arch);
	if (open <= 0.0) return;
	vec2 q = p + fRay * 0.24;
	float inner = hole(q, h, arch) * open;
	vec3 wood = d.y < 0.4 ? vec3(0.32, 0.18, 0.09) : d.y < 0.7 ? vec3(0.12, 0.2, 0.15) : vec3(0.27, 0.1, 0.07);
	float light = q.y - h.y * 0.42;
	vec2 leaf = abs(vec2(abs(q.x) - h.x * 0.5, mod(q.y + h.y, 0.85) - 0.42));
	float fine = 1.0 - smoothstep(0.02, 0.05, fPx.x);
	float panel = band(max(leaf.x - h.x * 0.32, leaf.y - 0.3), -0.02, 0.02, fPx.x) * step(light, 0.0);
	float gap = band(abs(q.x), -1.0, 0.012, fPx.x);
	vec3 tone = wood * (1.0 - 0.6 * max(panel, gap) * fine);
	float pane = band(light, 0.06, 2.0, fPx.y) * (1.0 - gap) * inner;
	tone = mix(tone, vec3(0.02), pane);
	fTone = mix(fTone * mix(1.0, 0.8, open), tone, inner);
	fGlow += pane * uNight * vec3(1.0, 0.66, 0.34) * 0.7;
	fGlass = max(fGlass, pane);
	fRough = mix(fRough, mix(0.42, 0.05, pane), inner);
	vec2 s = q + fSunAt.xy / max(fSunAt.z, 0.05) * 0.24;
	fSun *= mix(1.0, hole(s, h, arch), inner);
	fSky *= mix(1.0, 0.8, open);
}

 
void pipe(float u, vec3 house) {
	float x = u - 0.22;
	
	if (vSize.x > 24.0 && vRows.x > 5.5 && u > vSize.z)
		x = u - vSize.z - 2.0 * floor(vRows.x * 0.25 + 0.5) * vSize.w;
	float on = band(abs(x), -1.0, 0.055, fPx.x);
	fSun *= 1.0 - 0.8 * band(x * sign(-fSunAt.x), 0.05, 0.05 + 0.1 * abs(fSunAt.x) / max(fSunAt.z, 0.2), fPx.x + 0.01);
	fTone = mix(fTone, house.z < 0.5 ? vec3(0.16, 0.12, 0.09) : vec3(0.3, 0.31, 0.32), on);
	fLean.x = mix(fLean.x, x / 0.055 * 1.4 * (1.0 - smoothstep(0.03, 0.08, fPx.x)), on);
	fRough = mix(fRough, 0.5, on);
}
`,X=`
 
float hole(vec2 p, vec2 h, float arch) {
	float r = box(p, h);
	float up = p.y - (h.y - h.x);
	if (arch > 0.5 && up > 0.0)
		r = clamp((h.x - length(vec2(p.x, up))) / max(fPx.x, fPx.y) + 0.5, 0.0, 1.0);
	return r;
}

vec3 lampOf(float d) {
	return d < 0.25 ? vec3(1.0, 0.47, 0.17) : d < 0.62 ? vec3(1.0, 0.58, 0.27) : d < 0.9 ? vec3(1.0, 0.74, 0.46) : vec3(0.82, 0.9, 1.0);
}

 
float litShare(bool work) {
	float h = uHour < 12.0 ? uHour + 24.0 : uHour;
	float home = 0.5 * (1.0 - smoothstep(21.5, 25.5, h)) + 0.03
		+ 0.3 * smoothstep(29.0, 30.5, h);
	float desk = 0.45 * (1.0 - smoothstep(18.0, 22.5, h)) + 0.12 + 0.4 * smoothstep(30.0, 32.0, h);
	return work ? desk : home;
}

 
vec3 gLamp;

 
vec3 room(vec2 q, vec4 size, vec3 d, float lit, out vec3 glow) {
	vec2 side = vec2(fRay.x > 0.0 ? size.x : -size.x, fRay.y > 0.0 ? size.z : size.y);
	vec2 t = (side - q) / fRay;
	float z = min(min(abs(t.x), abs(t.y)), size.w);
	vec3 at = vec3(q + fRay * z, z);
	vec3 paint = mix(vec3(0.74, 0.68, 0.58), vec3(0.6, 0.62, 0.62), d.x);
	vec3 tone = paint;
	float bulb = 0.0;
	if (z >= size.w - 1e-3) {
		
		float high = size.y + mix(0.8, 2.0, d.y);
		tone = mix(tone, vec3(0.28, 0.17, 0.1), step(at.y, high) * step(abs(at.x - d.z + 0.5), 0.7));
		tone = mix(tone, d.zxy * 0.6, step(abs(at.y - size.y - 1.75), 0.28) * step(abs(at.x + d.x - 0.2), 0.36));
	} else if (abs(t.y) < abs(t.x)) tone = fRay.y > 0.0 ? vec3(0.8) : vec3(0.3, 0.2, 0.12);
	
	vec3 lamp = d.y < 0.55 ? vec3((d.y - 0.3) * size.x, size.z - 0.6, size.w * 0.45)
		: vec3((d.y < 0.78 ? -0.55 : 0.55) * size.x, size.y + 1.35, size.w * 0.6);
	gLamp = vec3(lamp.xy, 0.35 + 0.95 * fract(d.y * 7.31 + d.x * 3.7));
	
	vec2 off = q + fRay * lamp.z - lamp.xy;
	bulb = (1.0 - smoothstep(0.13, 0.17 + 2.0 * fPx.x, length(off * vec2(1.0, 1.5)))) * step(lamp.z, z);
	float far = length(at - lamp);
	glow = (tone * (0.12 + 1.7 / (1.0 + far * far * 0.8)) + bulb * 2.2) * lampOf(d.z) * lit * gLamp.z;
	return tone * 0.32 * exp(-z * 0.55);
}

 
float curtain(vec2 q, vec2 h, vec3 d, out float fold) {
	float wavy = sin(q.x * 58.0 + d.y * 9.0 + 1.6 * sin(13.0 * q.x + d.z * 20.0));
	fold = 0.84 + 0.16 * wavy * (1.0 - smoothstep(0.01, 0.035, fPx.x));
	if (d.x < 0.36) return 0.93 * smoothstep(-0.015, 0.015, abs(q.x) - h.x * (0.42 + 0.5 * d.y));
	if (d.x < 0.66) return 0.6;
	if (d.x < 0.8) return 0.96 * step(h.y * (1.0 - 1.7 * d.y), q.y);
	
	if (d.x < 0.93) return 0.78 * step(q.y, h.y * (0.1 * d.z - 0.12));
	return 0.0;
}

 
float blind(vec2 p, vec2 h, float arch, vec3 d, float kind, float seed, out vec3 tone) {
	vec3 of_ = dice(seed, 9.0, 61.0);
	tone = of_.y < 0.5 ? vec3(0.56, 0.55, 0.52) : of_.y < 0.75 ? vec3(0.62, 0.58, 0.49) : vec3(0.3, 0.31, 0.31);
	if (arch > 0.5 || of_.x > (kind < 0.5 ? 0.34 : kind < 1.5 ? 0.42 : kind < 3.5 ? 0.66 : 0.3)) return 0.0;
	float n = fract(d.z * 17.0 + d.y * 5.0);
	float down = n < 0.4 ? 0.0 : n < 0.62 ? 0.12 + 0.3 * d.x : n < 0.8 ? 0.45 + 0.35 * d.x : 0.985;
	vec2 r = p + fRay * 0.06;
	float edge = h.y - 2.0 * h.y * down;
	float on = band(r.y, edge, h.y, fPx.y) * band(abs(r.x), -1.0, h.x - 0.02, fPx.x) * step(0.01, down);
	float every = kind < 1.5 ? 0.045 : 0.075;
	float fine = 1.0 - smoothstep(every * 0.18, every * 0.42, fPx.y);
	float t = fract((r.y - edge) / every);
	tone *= 1.0 - fine * 0.55 * smoothstep(0.3, 0.0, t) - 0.12 * (1.0 - fine);
	tone *= 0.93 + 0.1 * d.y;
	
	tone = mix(tone, tone * 0.6, band(r.y, edge, edge + 0.035, fPx.y));
	return on;
}

 
void window(vec2 p, vec2 h, float depth, float arch, float style, vec3 frame, vec4 size, vec3 d,
	bool work) {
	float open = hole(p, h, arch);
	if (open <= 0.0) return;
	vec2 q = p + fRay * depth;
	float inner = hole(q, h, arch);
	
	vec2 t = abs((vec2(fRay.x > 0.0 ? h.x : -h.x, fRay.y > 0.0 ? h.y : -h.y) - p) / fRay);
	vec2 lean = t.x < t.y ? vec2(fRay.x > 0.0 ? -4.0 : 4.0, 0.0) : vec2(0.0, fRay.y > 0.0 ? -4.0 : 4.0);
	fLean = mix(fLean, lean * (1.0 - inner), open);
	fTone = mix(fTone, mix(fTone * 0.94, vec3(0.62), 0.25), open * (1.0 - inner));
	fSky = mix(fSky, mix(0.62, 0.7, inner), open);
	float glass = open * inner;
	if (glass <= 0.0) return;
	vec2 s = q + fSunAt.xy / max(fSunAt.z, 0.05) * depth;
	float sun = fSunAt.z > 0.0 ? hole(s, h, arch) : 0.0;
	vec3 e = dice(d.x * 4096.0, d.y * 4096.0, 7.0);
	
	e.xz = d.x < 0.75 ? gFlat.xy : e.xz;
	e.x = e.x < 0.4 ? 0.95 : (e.x - 0.4) * 1.55;
	vec3 tip = dice(d.y * 4096.0, d.z * 4096.0, style < 1.5 ? (q.x > 0.0 ? 12.0 : 11.0) : 10.0) - 0.5;
	
	float post = style < 1.5 ? band(abs(q.x), -1.0, 0.05, fPx.x) : 0.0;
	if (style < 1.5 && h.x > 0.74) post = band(abs(abs(q.x) - h.x * 0.36), -1.0, 0.05, fPx.x);
	else if (style > 0.5 && style < 1.5 && gJoin.z > 0.6) post = band(abs(q.x - h.x * 0.36), -1.0, 0.045, fPx.x);
	float beam = style < 0.5 ? band(abs(q.y - h.y * 0.36), -1.0, 0.045, fPx.y) : 0.0;
	float wood = max(max(1.0 - hole(q, h - 0.075, arch), post), beam);
	{
		
		vec3 d = e.y > 0.93 ? d : gJoin;
		if (style < 0.5 && d.y > 0.55)
			wood = max(wood, 0.8 * bars(q.y + h.y, h.y * 0.45, 0.014, fPx.y) * step(q.y, h.y * 0.36));
	}
	float groove = band(abs(abs(q.x) - 0.05), -1.0, 0.008, fPx.x) * step(style, 1.5);
	
	vec2 rim = abs(vec2(style < 1.5 ? abs(q.x) - h.x * 0.5 - 0.02 : q.x, q.y));
	vec2 in_ = vec2(style < 1.5 ? h.x * 0.5 - 0.07 : h.x - 0.065, h.y - 0.065);
	float shade = max(band(rim.x, in_.x - 0.02, in_.x + 0.002, fPx.x), band(rim.y, in_.y - 0.02, in_.y + 0.002, fPx.y));
	gTip = tip.xy * vec2(0.09, 0.06) + q / h * vec2(tip.z, tip.x) * 0.03;
	gWave = style < 0.5 ? 0.012 : 0.007;
	vec3 inside = vec3(0.022, 0.024, 0.026);
	vec3 light = vec3(0.0);
	float lit = step(d.z, litShare(work)) * uNight + step(d.z, 0.035) * 0.35 * (1.0 - uNight);
	inside = room(q, size, e, lit, light);
	float fold;
	float cloth = curtain(q, h, e, fold);
	vec3 linen = e.z < 0.6 ? vec3(0.5, 0.49, 0.46) : e.z < 0.8 ? vec3(0.47, 0.41, 0.31) : vec3(0.27, 0.29, 0.3);
	inside = mix(inside, linen * fold * (0.4 + 0.6 * sun), cloth);
	
	vec2 off = (q - gLamp.xy) * vec2(0.85, 0.75);
	float hot = 0.16 + 0.62 * exp(-dot(off, off)) * gLamp.z;
	light = mix(light, linen * 1.5 * fold * lampOf(e.z) * lit * hot, cloth * 0.85);
	if (e.y > 0.955 && style < 1.5 && q.x * (e.z - 0.5) > 0.0) {
		
		float leaf = band(abs(q.x), h.x * 0.72, h.x * 0.8, fPx.x);
		wood = max(leaf, 1.0 - hole(q, h - 0.05, arch));
		inside = inside * 0.35;
		gTip.x += 0.5 * sign(q.x);
	} else if (e.y > 0.9 && style > 0.5) {
		
		gTip.y += 0.1;
		wood = max(wood, band(h.y - q.y, 0.05, 0.13, fPx.y) * step(0.05, q.x * (e.z - 0.5) + 0.05));
	}
	vec3 slats;
	float covered = blind(p, h, arch, d, vKind.x, vKind.y * 255.0, slats);
	fTone = mix(fTone, mix(inside, frame * (1.0 - 0.45 * groove - 0.3 * shade), wood), glass);
	fTone = mix(fTone, slats, covered * open);
	fGlow += light * glass * (1.0 - wood) * 1.5 * (1.0 - covered * 0.94);
	fGlass = max(fGlass, glass * (1.0 - wood)) * (1.0 - covered);
	fSun = mix(fSun, sun * mix(0.12 + 0.88 * cloth, 1.0, max(wood, covered)), glass);
	fRough = mix(fRough, mix(0.04, 0.45, max(wood, covered)), glass);
	fSky = mix(fSky, mix(1.0, 0.72, wood), glass);
}
`,Z=`float citySoaked = uWet * (1.0 - cityLying);`;function Pe(e,t){let n=s(new i({vertexColors:!t}),{soak:.3,film:.22,head:[v,Ne,de,X,Y,J,y,b,ue,re].concat(t?.seen??[]).join(`
`),colour:(t?.colour??``)+ie,rough:ae,glow:oe}),r=n.onBeforeCompile,a=n.customProgramCacheKey();return n.onBeforeCompile=(i,a)=>{r.call(n,i,a),Object.assign(i.uniforms,e,t?.uniforms),i.vertexShader=i.vertexShader.replace(`#include <common>`,`#include <common>\n${t?.head??`
attribute vec2 aAt;
attribute vec4 aSize, aRows, aPane, aKind;
flat varying vec4 vSize, vRows, vPane, vKind;
varying vec2 vAt;
`}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>\n${t?.vertex??``}${ne}`),i.fragmentShader=i.fragmentShader.replace(Z,`cityLying *= 1.0 - fCover;\n${Z.replace(`;`,` * (1.0 - fCover);`)}`).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>\n${se}`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>\n${le}`).replace(`#include <opaque_fragment>`,`#include <opaque_fragment>\n${ce}`)},n.customProgramCacheKey=()=>`faces${t?.name??``} ${a}`,n}var Q=256,Fe=(e,t,n)=>{let r=Math.imul(e+1,374761393)^Math.imul(t+1,668265263)^Math.imul(n,0x85ebca77);return r=Math.imul(r^r>>>13,0x4bf19f61),((r^r>>>16)>>>0)/4294967296};function $(e,t,n,r,i){let[a,o]=[e*n,t*r],[s,c]=[Math.floor(a),Math.floor(o)],l=e=>e*e*(3-2*e),[u,d]=[l(a-s),l(o-c)],f=(e,t)=>Fe((s+e)%n,(c+t)%r,i);return(f(0,0)*(1-u)+f(1,0)*u)*(1-d)+(f(0,1)*(1-u)+f(1,1)*u)*d}function Ie(){let i=new Uint8Array(Q*Q*4);for(let e=0;e<Q;e++)for(let t=0;t<Q;t++){let[n,r]=[t/Q,e/Q],a=(e*Q+t)*4;[$(n,r,128,128,1)*.5+$(n,r,64,64,2)*.5,$(n,r,4,4,3)*.6+$(n,r,9,9,4)*.4,$(n,r,80,3,5)*.6+$(n,r,32,2,6)*.4,$(n,r,12,12,7)*.5+$(n,r,27,27,8)*.5].forEach((e,t)=>i[a+t]=e*255)}let a=new t(i,Q,Q,e);return a.wrapS=a.wrapT=r,a.minFilter=o,a.magFilter=n,a.generateMipmaps=!0,a.anisotropy=4,a.needsUpdate=!0,a}export{J as a,y as c,g as d,te as f,Y as i,v as l,Pe as n,Me as o,X as r,b as s,Ie as t,f as u};