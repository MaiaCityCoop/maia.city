// Shader functions as functions here, so that a gate asks the very text the graphics card runs. For
// simple ones: numbers, places as { x, y, z }, no swizzles that are written to.
const WORDS = `const { abs, atan2, cos, exp, max, min, pow, sign, sin, sqrt } = Math;
	const clamp = (v, a, b) => min(max(v, a), b), fract = (v) => v - Math.floor(v);
	const mix = (a, b, t) => a + (b - a) * t, atan = atan2, length = (v) => Math.hypot(...v);
	const vec2 = (x, y) => [x, y], step = (a, v) => (v < a ? 0 : 1);
	const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };`;

/** The functions of these names, cut out of a shader's text. */
export function shaderOf<T>(text: string, ...names: string[]): T {
	const found = names.map((name) => {
		const own = new RegExp(`\\n(?:float|void) ${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\n\\}`).exec(
			text
		);
		// One of a single line.
		const short = new RegExp(`\\n(?:float|void) ${name}\\(([^)]*)\\) \\{ ?(.*) \\}\\n`).exec(text);
		const [, takes, does] = short ?? own ?? [];
		if (takes === undefined) throw new Error(`no ${name} in that shader`);
		const params = takes.replace(/\b(?:inout|out|float|int|vec3) /g, '');
		return `function ${name}(${params}) {${does!.replace(/\b(?:float|vec2) (?=\w+ ?=)/g, 'let ')}}`;
	});
	return new Function(`${WORDS}\n${found.join('\n')}\nreturn { ${names.join(', ')} };`)() as T;
}
