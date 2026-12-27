// What makes shaders safe to exchange. A shader plug is one GLSL function that takes the place of
// another with the same head. It reads what is there and brings no picture of its own, so the 16
// pictures a card allows are never passed. Numbers go in as uniforms and need no new program.
import type {
	Camera,
	Material,
	Mesh,
	Object3D,
	Scene,
	ShaderMaterial,
	WebGLProgramParametersWithUniforms,
	WebGLRenderer,
	WebGLRenderTarget
} from 'three';

type Shader = WebGLProgramParametersWithUniforms;

/** Finds a head whatever its spaces, and with the brace on the same line or the next. */
const headIn = (head: string) =>
	new RegExp(
		`${head
			.trim()
			.replace(/[()[\]{}.*+?^$|\\]/g, '\\$&')
			.replace(/\s+/g, '\\s+')}\\s*\\{`,
		'g'
	);

/** One GLSL function out of a text, from its head to its last brace. */
export function cut(text: string, head: string): string {
	const found = headIn(head).exec(text);
	if (!found) throw new Error(`there is no ${head}`);
	let open = 1;
	for (let i = found.index + found[0].length; i < text.length; i++) {
		if (text[i] === '{') open++;
		if (text[i] === '}' && --open === 0) return text.slice(found.index, i + 1);
	}
	throw new Error(`${head} has no end`);
}

/** Puts another function in the place of the one with this head. It throws when there is none. */
export const put = (text: string, head: string, glsl: string): string =>
	text.replace(cut(text, head), () => glsl);

const LOOP = /\bfor\b[^;]*;[^;]*;[^)]*\)/g;
const COUNTS = /^for\(int(\w+)=0;\1<(\d+);\1\+\+\)$/;
/** Everything a loop could do to its own counter besides `int i = 0` and `i++` in its head. */
const writes = (code: string, i: string) =>
	code.match(
		new RegExp(
			`\\b${i}\\b[\\s)]*(?:(?:[-+*/%&|^]|<<|>>)?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)[\\s(]*${i}\\b`,
			'g'
		)
	)?.length ?? 0;

/** Loops that do more than count from 0 to a number that stands there. */
function loopsWrong(code: string): string[] {
	const out: string[] = [];
	const counters = new Map<string, number>();
	for (const [loop] of code.matchAll(LOOP)) {
		const counter = COUNTS.exec(loop.replace(/\s+/g, ''))?.[1];
		if (!counter) out.push(`does not count: ${loop}`);
		else counters.set(counter, (counters.get(counter) ?? 0) + 1);
	}
	for (const [i, times] of counters)
		if (writes(code, i) > times * 2) out.push(`changes ${i}, which counts a loop`);
	if (counters.size && /\b(?:in)?out\s+(?:\w+\s+)?int\b/.test(code))
		out.push('has loops and hands out whole numbers, which could be their counters');
	return out;
}

/**
 * How many turns the busiest function makes: its loops, times itself and all it calls. One that
 * leads back to itself makes them for ever. Functions may share a name; then each counts for all.
 */
function turnsOf(code: string): number {
	const heads = [...code.matchAll(/\b\w+\s+(?!(?:if|for|switch)\b)(\w+)\s*\([^()]*\)\s*\{/g)];
	const bodies = heads.map((head, i) => ({
		name: head[1]!,
		body: code.slice(head.index + head[0].length, heads[i + 1]?.index)
	}));
	const known = new Map<string, number>();
	const turns = (name: string): number => {
		if (known.has(name)) return known.get(name)!;
		known.set(name, Infinity);
		let sum = 0;
		for (const { body } of bodies.filter((one) => one.name === name)) {
			let work = 1;
			for (const [, called] of body.matchAll(/\b(\w+)\s*\(/g))
				if (bodies.some((one) => one.name === called)) work += turns(called!);
			for (const [loop] of body.matchAll(LOOP))
				work *= Number(COUNTS.exec(loop.replace(/\s+/g, ''))?.[2] ?? 1);
			sum += work;
		}
		known.set(name, sum);
		return sum;
	};
	return Math.max(0, ...bodies.map(({ name }) => turns(name)));
}

/** Why a text may not stand in for the function with this head; empty when it may. */
export function glslWrong(glsl: string, head: string): string[] {
	const code = glsl.replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
	const out: string[] = [];
	const heads = [...code.matchAll(headIn(head))].length;
	if (heads !== 1) out.push(`has ${heads || 'no'} function with the head '${head}'`);
	for (const word of ['uniform', 'varying', 'attribute', 'discard', 'while', 'do'])
		if (new RegExp(`\\b${word}\\b`).test(code)) out.push(`says ${word}`);
	for (const bad of ['#', 'gl_']) if (code.includes(bad)) out.push(`says ${bad}`);
	// At the end of a comment it would take the next line into it, and hide what follows from here.
	if (glsl.includes('\\')) out.push('says \\');
	const odd = /[^\t\n -~]/u.exec(code);
	if (odd) out.push(`says ${odd[0]}, which is fine in a comment only`);
	// A card cannot be stopped, so whatever a text does has to be bounded by what stands in it.
	out.push(...loopsWrong(code));
	const turns = turnsOf(code);
	if (turns > 64) out.push(`its loops and calls make ${turns} turns, and 64 are enough`);
	let open = 0;
	for (const c of code) if ((open += c === '{' ? 1 : c === '}' ? -1 : 0) < 0) break;
	if (open) out.push('has a brace too many');
	return out;
}

let grafts = 0;
/**
 * Changes a material's shader after its part and weathered() are done with it. three takes a program
 * it already has whenever the key is the same, and never looks at the text. So say in `text` what is
 * put in: equal texts share a program. Without it the material gets one of its own.
 */
export function graft<M extends Material>(
	material: M,
	change: (shader: Shader) => void,
	text = `${grafts++}`
): M {
	const before = material.onBeforeCompile;
	const key = `${material.customProgramCacheKey()}\n${text}`;
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		change(shader);
	};
	material.customProgramCacheKey = () => key;
	return material;
}

export const materialsOf = (object: Object3D): Material[] => {
	const all = new Set<Material>();
	object.traverse((o) => {
		const { material, customDepthMaterial, customDistanceMaterial } = o as Partial<Mesh>;
		for (const one of [material, customDepthMaterial, customDistanceMaterial].flat())
			if (one) all.add(one);
	});
	return [...all];
};

/** What is drawn, and into which picture: left out, it is the one the whole city is drawn into. */
export type Drawn = { object: Object3D; into?: WebGLRenderTarget | null };

/** Whether something that is drawn holds this text, so that it is compiled before anyone sees it. */
export const holds = (drawn: readonly Drawn[], text: string): boolean =>
	drawn
		.flatMap(({ object }) => materialsOf(object))
		.some((material) => {
			const { fragmentShader, vertexShader } = material as Partial<ShaderMaterial>;
			const texts = [fragmentShader, vertexShader, material.customProgramCacheKey()];
			return texts.some((one) => one?.includes(text));
		});

/**
 * Compiles what is new beside the running city, so its first frame does not stop. A shader that
 * does not compile throws here, before anyone sees it; three alone would draw nothing and go on.
 */
export async function warm(
	renderer: WebGLRenderer,
	drawn: readonly Drawn[],
	camera: Camera,
	scene: Scene,
	/** The picture the city is drawn into. A program for the screen is another one. */
	city: WebGLRenderTarget | null
): Promise<void> {
	const before = renderer.getRenderTarget();
	const ready: Promise<unknown>[] = [];
	try {
		for (const { object, into = city } of drawn) {
			renderer.setRenderTarget(into);
			ready.push(renderer.compileAsync(object, camera, scene));
		}
	} finally {
		renderer.setRenderTarget(before);
	}
	await Promise.all(ready);
	const failed: string[] = [];
	const { onShaderError } = renderer.debug;
	renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
		const logs = [gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)];
		failed.push(logs.find(Boolean) ?? gl.getProgramInfoLog(program) ?? 'a shader does not run');
	};
	// three looks for errors at a program's first use, and asking for its uniforms is one.
	for (const program of renderer.info.programs ?? []) program.getUniforms();
	renderer.debug.onShaderError = onShaderError;
	if (failed.length) throw new Error(failed.join('\n'));
}
