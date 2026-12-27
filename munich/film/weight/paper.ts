// A graphics card and a drawing canvas of paper: they answer three as a phone would and draw
// nothing. With them the whole city is built in Bun, without a browser, and every byte it asks of a
// card can be counted (card.ts). What a phone's picture looks like, or how fast it is, they cannot
// tell.
type Loose = Record<string, unknown>;

/** The names three compares or hands on by their true numbers; any other may be any number. */
const TRUE: Record<string, number> = {
	...{ TEXTURE_2D: 0x0de1, TEXTURE_3D: 0x806f, TEXTURE_CUBE_MAP: 0x8513, TEXTURE_2D_ARRAY: 0x8c1a },
	...{ TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515, TEXTURE0: 0x84c0, RENDERBUFFER: 0x8d41 },
	...{ ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893, UNIFORM_BUFFER: 0x8a11 },
	...{ R8: 0x8229, R8UI: 0x8232, R8I: 0x8231, R16F: 0x822d, R32F: 0x822e, RG8: 0x822b },
	...{ R16I: 0x8233, R16UI: 0x8234, R32I: 0x8235, R32UI: 0x8236, RG16F: 0x822f, RG32F: 0x8230 },
	...{ RGB8: 0x8051, SRGB8: 0x8c41, RGB16F: 0x881b, RGB32F: 0x8815, RGB565: 0x8d62 },
	...{ RGBA8: 0x8058, SRGB8_ALPHA8: 0x8c43, RGBA4: 0x8056, RGB5_A1: 0x8057, RGBA16F: 0x881a },
	...{ RGBA32F: 0x8814, RGBA8UI: 0x8d7c, RGBA16UI: 0x8d76, RGBA32UI: 0x8d70, RGBA32I: 0x8d82 },
	...{ R11F_G11F_B10F: 0x8c3a, RGB9_E5: 0x8c3d, RGB10_A2: 0x8059 },
	...{ DEPTH_COMPONENT16: 0x81a5, DEPTH_COMPONENT24: 0x81a6, DEPTH_COMPONENT32F: 0x8cac },
	...{ DEPTH24_STENCIL8: 0x88f0, DEPTH32F_STENCIL8: 0x8cad, RGBA: 0x1908, RGB: 0x1907 },
	...{ COMPRESSED_R11_EAC: 0x9270, COMPRESSED_RG11_EAC: 0x9272, COMPRESSED_RGB8_ETC2: 0x9274 },
	...{ COMPRESSED_RGBA8_ETC2_EAC: 0x9278, COMPRESSED_SRGB8_ALPHA8_ETC2_EAC: 0x9279 },
	...{ RED: 0x1903, RG: 0x8227, ALPHA: 0x1906, LUMINANCE: 0x1909, NO_ERROR: 0, NONE: 0 }
};
/** A paper card cannot tell which pictures a shader leaves unused, so it has places for all. */
const LIMITS: Record<string, unknown> = {
	...{ MAX_TEXTURE_IMAGE_UNITS: 96, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 96, MAX_TEXTURE_SIZE: 8192 },
	...{ MAX_COMBINED_TEXTURE_IMAGE_UNITS: 192, MAX_CUBE_MAP_TEXTURE_SIZE: 8192, MAX_SAMPLES: 4 },
	...{ MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 15 },
	...{ MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_ARRAY_TEXTURE_LAYERS: 2048, MAX_DRAW_BUFFERS: 8 },
	...{ MAX_UNIFORM_BUFFER_BINDINGS: 24, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 16 },
	...{ VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', SAMPLES: 0 }
};
/** What phones bring; the blocks of desktop cards are not among it. */
const BRINGS = [
	...['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear'],
	...['EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile', 'WEBGL_lose_context'],
	...['WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_astc']
];

type Shader = { vertex: boolean; source: string };
type Named = { name: string; type: number; size: number };
type Program = { shaders: Shader[]; samplers?: Named[]; corners?: Named[] };

/** A name of its own: one cut out of a text keeps the whole text in memory. */
const own = (name: string) => [...name].join('');
const plain = (glsl: string) => glsl.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
/** All names a shader declares after a word such as `uniform`, each once. */
function declared(sources: string[], what: RegExp, number: (type: string) => number): Named[] {
	const all = new Map<string, Named>();
	for (const source of sources)
		for (const [, type, list] of plain(source).matchAll(what))
			for (const one of list!.split(',')) {
				const [, cut, size] = /(\w+)\s*(?:\[\s*(\d+)\s*\])?/.exec(one) ?? [];
				if (!cut) continue;
				const name = own(cut);
				const count = Number(size ?? 1);
				all.set(name, { name: size ? `${name}[0]` : name, type: number(type!), size: count });
			}
	return [...all.values()];
}
const SAMPLER = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)*(\w*sampler\w+)\s+([^;]+);/g;
const CORNER = /(?:^|\n)\s*(?:in|attribute)\s+(?:(?:highp|mediump|lowp)\s+)*(\w+)\s+([^;]+);/g;
/** three tells the kinds of samplers apart by these numbers. */
const KINDS: Record<string, number> = {
	...{ sampler2D: 0x8b5e, sampler3D: 0x8b5f, samplerCube: 0x8b60, sampler2DShadow: 0x8b62 },
	...{ sampler2DArray: 0x8dc1, usampler2D: 0x8dd2, isampler2D: 0x8dca, usampler2DArray: 0x8dd7 },
	...{ samplerCubeShadow: 0x8dc5, sampler2DArrayShadow: 0x8dc4 }
};

/** The card. Everything it is not asked about in here it does without a word. */
export function paperCard(canvas: object): WebGL2RenderingContext {
	const names = new Map<string, number>();
	const constant = (name: string) => {
		if (TRUE[name] !== undefined) return TRUE[name]!;
		if (!names.has(name)) names.set(name, 0x100000 + names.size);
		return names.get(name)!;
	};
	const nameOf = (value: number) => [...names].find(([, v]) => v === value)?.[0] ?? '';
	const samplersOf = (p: Program) =>
		(p.samplers ??= declared(
			p.shaders.map((s) => s.source),
			SAMPLER,
			(type) => KINDS[type] ?? 0x8b5e
		));
	const cornersOf = (p: Program) =>
		(p.corners ??= declared(
			p.shaders.filter((s) => s.vertex).map((s) => s.source),
			CORNER,
			() => 0x8b52
		));
	const card: Loose = {
		canvas,
		drawingBufferColorSpace: 'srgb',
		getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: false }),
		getSupportedExtensions: () => BRINGS,
		getExtension: (name: string) =>
			BRINGS.includes(name) ? new Proxy({}, { get: (_, key) => constant(String(key)) }) : null,
		getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
		getParameter: (what: number) => {
			const name = nameOf(what);
			if (/BOX|VIEWPORT|CLEAR_VALUE/.test(name)) return new Float32Array(4);
			return LIMITS[name] ?? 0;
		},
		createShader: (kind: number): Shader => ({
			vertex: kind === constant('VERTEX_SHADER'),
			source: ''
		}),
		shaderSource: (shader: Shader, source: string) => void (shader.source = source),
		createProgram: (): Program => ({ shaders: [] }),
		attachShader: (program: Program, shader: Shader) => void program.shaders.push(shader),
		// From here on a real card has the program, and the page no longer has its text. Hundreds of
		// them would count as the page's own arrays.
		linkProgram: (program: Program) => {
			samplersOf(program);
			cornersOf(program);
			for (const shader of program.shaders) shader.source = '';
		},
		getShaderParameter: () => true,
		getShaderInfoLog: () => '',
		getProgramInfoLog: () => '',
		getProgramParameter: (program: Program, what: number) => {
			if (what === constant('ACTIVE_UNIFORMS')) return samplersOf(program).length;
			if (what === constant('ACTIVE_ATTRIBUTES')) return cornersOf(program).length;
			return true;
		},
		getActiveUniform: (program: Program, i: number) => samplersOf(program)[i],
		getUniformLocation: (_: Program, name: string) => ({ name }),
		getActiveAttrib: (program: Program, i: number) => cornersOf(program)[i],
		getAttribLocation: (program: Program, name: string) =>
			cornersOf(program).findIndex((c) => c.name === name),
		checkFramebufferStatus: () => constant('FRAMEBUFFER_COMPLETE'),
		isContextLost: () => false,
		getError: () => 0,
		fenceSync: () => ({}),
		clientWaitSync: () => constant('ALREADY_SIGNALED')
	};
	const made = (key: string) => (/^create/.test(key) ? () => ({}) : () => null);
	return new Proxy(card, {
		get: (own, key) => {
			if (typeof key !== 'string' || key in own) return own[key as string];
			if (/^[A-Z][A-Z0-9_]+$/.test(key)) return constant(key);
			return (own[key] = made(key));
		}
	}) as unknown as WebGL2RenderingContext;
}

/** A pen that leaves no trace, but measures words and hands out empty pixels. */
function paperPen(canvas: Loose): object {
	const pen: Loose = {
		canvas,
		measureText: (text: string) => ({
			...{ width: text.length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 },
			...{ actualBoundingBoxLeft: 0, actualBoundingBoxRight: text.length * 10 }
		}),
		getImageData: (_x: number, _y: number, width: number, height: number) => ({
			...{ data: new Uint8ClampedArray(width * height * 4), width, height }
		}),
		createImageData: (width: number, height: number) => ({
			...{ data: new Uint8ClampedArray(width * height * 4), width, height }
		})
	};
	const paint = { addColorStop: () => {}, setTransform: () => {} };
	return new Proxy(pen, {
		get: (own, key) =>
			key in own ? own[key as string] : /^create/.test(String(key)) ? () => paint : () => {}
	});
}

export function paperCanvas(width = 300, height = 150): HTMLCanvasElement {
	const canvas: Loose = {
		...{ width, height, style: {}, setAttribute: () => {} },
		...{ addEventListener: () => {}, removeEventListener: () => {} }
	};
	let pen: object | undefined;
	let card: object | undefined;
	canvas.getContext = (kind: string) =>
		kind === '2d' ? (pen ??= paperPen(canvas)) : (card ??= paperCard(canvas));
	return canvas as unknown as HTMLCanvasElement;
}

/** Gives Bun the few things of a browser the city asks for, until the returned function is called. */
export function paperPage(): () => void {
	const world = globalThis as unknown as Loose;
	const page: Loose = {
		document: {
			...{ hidden: false, addEventListener: () => {}, removeEventListener: () => {} },
			createElement: () => paperCanvas(),
			createElementNS: () => paperCanvas()
		},
		// It is made with `new`, and hands out a canvas like any other.
		OffscreenCanvas: class {
			constructor(width: number, height: number) {
				// biome-ignore lint/correctness/noConstructorReturn: a stand-in for the browser's own
				return paperCanvas(width, height);
			}
		},
		createImageBitmap: async () => ({ width: 1024, height: 1024, close: () => {} }),
		// Whoever has no helper does the work itself.
		Worker: () => {
			throw new Error('no helper on paper');
		}
	};
	const before = Object.entries(page).map(([key]) => [key, world[key]] as const);
	Object.assign(world, page);
	return () => {
		for (const [key, was] of before) {
			if (was === undefined) delete world[key];
			else world[key] = was;
		}
	};
}
