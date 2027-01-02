// What each kind of document must say, checked before a branch moves to it. The engine reads only
// this; whatever else a document's data holds is kept and shown, not obeyed.
import * as z from 'zod';
import { type Content, type DocKind, type Link, SOUND_LANES } from '../shared';
import { OpError } from '../ops/registry';

const name = z.string().regex(/^[a-z][a-z0-9_]{0,40}$/, 'a name: a-z, 0-9 and _');
const point = z.tuple([z.number(), z.number(), z.number()]);
const link = z.object({ doc: z.string(), at: z.string() });
const params = z.record(name, z.number());

/** A number a program asks for: a switch is one from 0 to 1 in steps of 1. */
const dial = z.object({
	label: z.string(),
	min: z.number(),
	max: z.number(),
	step: z.number().positive(),
	value: z.number(),
	/** A look's: the light it belongs to ("Candles"). A film's lanes show each light by itself. */
	light: z.string().min(1).max(24).optional()
});
const material = z.object({ shader: link, params: params.default({}) });

const n = z.number();
/** What a film's key may say of the light; what it does not say is the world's. */
const light = z.strictObject({
	sun: z.strictObject({ height: n, turn: n, strength: n, warmth: n }).partial().optional(),
	sky: z.strictObject({ strength: n }).optional(),
	/** Settings of the world's look, by name. */
	look: params.optional()
});

/** What a film is set to, by name: which variant of what lies in it is meant. */
const settings = z.record(name, z.string().max(40));

/** Where a clip lies: `at` a second of the film, or as far from what it goes with. What it can go
 * with ({ shot }, { line }, { world: a second }) is for the film's cut programs to know. */
const place = {
	id: z.string(),
	at: n.default(0),
	to: z.record(name, z.union([z.string(), n])).optional(),
	/** It is there only while the film is set so: { founders: one }. */
	when: settings.optional()
};
const line = z.object({
	...place,
	seconds: n.positive(),
	voice: name,
	text: z.string().max(200)
});
/** Light in a lane of its own: over what the shots set, for as long as it lasts. */
const lit = z.object({
	...place,
	title: z.string().max(200),
	seconds: n.positive().max(3600),
	light,
	until: light.optional()
});
const sound = z.object({
	...place,
	lane: z.enum(SOUND_LANES),
	/** The BLAKE3 hash that engine.sound answered. */
	sound: z.string().regex(/^[0-9a-f]{64}$/, 'the hash of a kept sound (engine.sound)'),
	title: z.string().max(200),
	seconds: n.positive().max(600),
	/** Where in the sound it begins, how loud it is, and how long it comes and goes. */
	skip: n.min(0).optional(),
	volume: n.min(0).max(2).optional(),
	in: n.min(0).optional(),
	out: n.min(0).optional()
});

/** A video over the world: while it lies there it is what is seen. */
const clip = z.object({
	...place,
	/** The BLAKE3 hash that engine.video_add answered. */
	video: z.string().regex(/^[0-9a-f]{64}$/, 'the hash of a kept video (engine.video_add)'),
	title: z.string().max(200),
	seconds: n.positive().max(600),
	/** Where in the video it begins, and how long it comes and goes, over what the world shows then. */
	skip: n.min(0).optional(),
	in: n.min(0).optional(),
	out: n.min(0).optional()
});

const part = n.min(0).max(1);
const picture = z
	.string()
	.regex(/^[0-9a-f]{64}$/, 'the hash of a kept picture (engine.picture_add)');
/** A still moment of a film's world with words over it. */
const still = {
	...{ from: n.min(0), light: light.optional() },
	/** Where it is seen from: always in a world, never in a film that is drawn. */
	...{ eye: point.optional(), look: point.optional(), fov: n.optional() },
	/** A drawn film's: a scene with its words in it, instead of a second of the film. */
	scene: z.string().max(60).optional(),
	/** Line by line, each word or two as large as it says: hundredths of the picture's width. */
	lines: z.array(
		z.array(
			z.object({
				...{ text: z.string().max(80), size: n.min(1).max(30) },
				color: z.string().regex(/^#[0-9a-f]{6}$/)
			})
		)
	)
};

/** Another timeline where a shot would be, with all it holds: its shots, lines, sounds, clips. It
 * stands there as long as it lasts, or for `seconds`: then its last shot is longer or shorter. */
const held = z.object({
	id: z.string(),
	title: z.string().max(200).optional(),
	timeline: link,
	seconds: n.positive().max(600).optional()
});
const shot = z.object({
	id: z.string(),
	title: z.string(),
	seconds: z.number().positive().max(600),
	/** The world's second at which the shot begins, and how fast time runs in it. */
	from: z.number().min(0),
	speed: z.number().default(1),
	fade: z.number().min(0).default(0),
	keys: z
		.array(
			z.object({
				id: z.string(),
				t: z.number(),
				eye: point,
				look: point,
				fov: z.number(),
				light: light.optional()
			})
		)
		.default([]),
	/** A drawn film's: which of the draw programs' scenes it is, by name. */
	scene: z.string().max(60).optional(),
	/** What is said or thought, from a second of the shot on; a say program shows it. */
	lines: z
		.array(
			z.object({
				id: z.string(),
				at: z.number().min(0),
				seconds: z.number().positive(),
				voice: name,
				text: z.string().max(200)
			})
		)
		.default([])
});

/** Whether a text is JSON with named values in it. */
function isData(text: string) {
	try {
		const value: unknown = JSON.parse(text);
		return !!value && typeof value === 'object' && !Array.isArray(value);
	} catch {
		return false; // no JSON at all: the document is refused with this answer
	}
}

const KINDS = {
	/** grow makes parts once, step places them for a moment in time, shade is a surface in WGSL, gate
	 * says what is wrong with a run (trace.ts), look is the light and the passes that make the picture,
	 * say the words over a film, cut works out what a film shows and when, draw draws a film's scenes
	 * or what lies over them, face draws one component of a screen in the chat, code is no program by itself but Rust that others share. */
	program: z.object({
		type: z.enum(['grow', 'step', 'shade', 'gate', 'look', 'say', 'cut', 'draw', 'face', 'code']),
		/** A face's: what it is good for, and data that fills it, as JSON, which shows its shape. */
		face: z
			.object({ for: z.string().min(1).max(300), example: z.string().max(20_000).refine(isData) })
			.optional(),
		/** Documents of type code that it is compiled with, each a module by its id: `mod kit;`. */
		uses: z
			.array(z.object({ id: name, program: link }))
			.max(8)
			.default([]),
		params: z.record(name, dial).default({}),
		parts: z.array(name).default([]),
		materials: z.array(name).default([]),
		/** A look's, in their order; the last is what is shown. `size`: its share of the picture's.
		 * `level`: a device that is too slow leaves out the highest first. */
		passes: z
			.array(
				z.object({
					id: name,
					file: z.string(),
					size: z.number().min(0.1).max(1),
					level: z.number().int().min(0).max(3)
				})
			)
			.max(6)
			.default([]),
		/** A look's setting that mostly stands at 0 or at 1, such as day: for both there are shaders of
		 * their own, without all that the other end needs. */
		apart: name.optional()
	}),
	asset: z.object({
		program: link,
		seed: z.number().int().min(0).default(1),
		params: params.default({}),
		materials: z.record(name, material),
		/** Its parts belong together as they grew, as a chair's do: the Library shows it as one thing. */
		whole: z.boolean().optional(),
		/** A program of type look, in which the Library shows it; without one the kernel's plain one. */
		look: material.optional()
	}),
	world: z.object({
		/** How long what happens here takes; then it begins again. */
		seconds: z.number().positive().max(3600).default(30),
		/** Its card in the Playground. Without one the card says its title. */
		thumbnail: picture.optional(),
		/** In full screen it is drawn in no more lines than this, for one that has much to draw: 1080. */
		lines: z.number().int().min(720).max(4320).optional(),
		sun: z.object({
			height: z.number(),
			turn: z.number(),
			strength: z.number(),
			warmth: z.number()
		}),
		sky: z.object({ strength: z.number() }),
		/** Its light by the hour, the hour it opens at, and the face that one pulls from hour to
		 * hour in the Playground. Between two hours each setting goes from one to the other, and from the
		 * last over midnight to the first. */
		day: z
			.object({
				starts: n.min(0).max(24).default(12),
				slider: link.optional(),
				keys: z
					.array(z.object({ id: name, at: n.min(0).max(24), light }))
					.min(2)
					.max(12)
			})
			.optional(),
		/** A program of type look; without one the kernel's own plain one. */
		look: material.optional(),
		floor: material,
		assets: z.record(name, link),
		nodes: z.array(
			z.object({
				...{ id: z.string(), asset: name, parts: z.array(name), place: point },
				/** Degrees round its own middle, against the clock as seen from above. */
				turn: z.number().optional(),
				/** How many times as large as it grew. */
				size: z.number().positive().max(100).optional(),
				/** Which of its parts carry somebody who walks: floors, steps, the land. */
				ground: z.array(name).optional(),
				/** It stands round everything, as a hall does, and throws no shadow. */
				around: z.boolean().optional()
			})
		),
		/** Where it can be looked at from, and walked about from; the Playground opens at the first. */
		views: z
			.array(
				z.object({
					...{ id: z.string(), title: z.string().min(1).max(60), eye: point, look: point },
					fov: z.number().min(10).max(110).default(60)
				})
			)
			.max(24)
			.optional(),
		steps: z.array(
			z.object({
				id: z.string(),
				program: link,
				asset: name,
				place: point,
				params: params.default({}),
				text: z.string().max(20_000).default('')
			})
		)
	}),
	timeline: z.object({
		settings: settings.optional(),
		/** Without one the film is drawn: see `draws`. */
		world: link.optional(),
		/** Which shelf of Timelines it is on, and the shape of its picture: longform and 16:9 if it
		 * does not say. */
		form: z.enum(['longform', 'short', 'snippet']).optional(),
		shape: z.enum(['16:9', '9:16']).optional(),
		/** Its card in Timelines. Without one the card says the cover's words. */
		thumbnail: picture.optional(),
		/** What it shows while it stands at its beginning: a still moment of its world, and words. */
		cover: z
			.object({
				...still,
				/** Somebody cut out of a picture, who stands at its foot before all else: where their middle is,
				 * and how high they are, shares of the cover's width and height. */
				cutout: z
					.object({
						picture,
						title: z.string().min(1).max(200),
						...{ at: part.default(0.5), high: n.min(0.1).max(1) }
					})
					.optional(),
				/** A second moment at the right of a cut, which goes from one share of the picture's width at
				 * its top to another at its foot. */
				beside: z.object({ ...still, cut: z.tuple([part, part]) }).optional()
			})
			.optional(),
		/** Who thinks or speaks in it, each in a colour of their own. */
		voices: z
			.record(name, z.object({ name: z.string(), color: z.string().regex(/^#[0-9a-f]{6}$/) }))
			.default({}),
		/** Programs of type cut, one after the other: when everything is, the camera, the light. */
		cuts: z
			.array(z.object({ id: z.string(), program: link, params: params.default({}) }))
			.max(8)
			.default([]),
		/** Programs of type say: what stands over the picture. */
		says: z
			.array(z.object({ id: z.string(), program: link, params: params.default({}) }))
			.max(8)
			.default([]),
		/** Programs of type draw: the film's scenes, and what lies over them. Each draws what it knows. */
		draws: z
			.array(z.object({ id: z.string(), program: link, params: params.default({}) }))
			.max(8)
			.default([]),
		/** Lanes of their own. A clip stands by itself or goes with something (`to`). */
		lines: z.array(line).default([]),
		sounds: z.array(sound).default([]),
		lights: z.array(lit).default([]),
		clips: z.array(clip).default([]),
		/** One after the other: each a shot, or another timeline that stands in its place. */
		shots: z.array(z.union([held, shot]))
	})
} as const satisfies Record<DocKind, z.ZodType>;

/** Every line has a voice, and every shot something to see. */
function checkFilm(film: z.infer<typeof KINDS.timeline>) {
	const { world, cover, voices, lines } = film;
	const shots = film.shots.filter((s) => 'speed' in s);
	const nowhere = [cover, cover?.beside].some((c) => c && !(c.eye && c.look && c.fov));
	if (world && nowhere)
		throw new OpError(400, 'bad_input: data.cover: eye, look and fov say where it is seen from');
	const blind = shots.find((s) => (world ? !s.keys.length : !s.scene));
	const wants = world ? 'at least one key: where it is seen from' : 'a scene, as the film is drawn';
	if (blind) throw new OpError(400, `bad_input: shot ${blind.id} needs ${wants}`);
	const said = [...shots.flatMap((s) => s.lines), ...lines];
	const nobody = said.find((l) => !Object.hasOwn(voices, l.voice));
	if (nobody) throw new OpError(400, `bad_input: line ${nobody.id}: no voice ${nobody.voice}`);
}

/** Throws what is wrong with a document of this kind, naming the place. */
export function checkKind(kind: DocKind, { data, files }: Content) {
	const read = KINDS[kind].safeParse(data);
	if (!read.success) {
		const [outer] = read.error.issues;
		// What is neither one nor the other is told what it lacks to be the last of them: a shot.
		const inner = outer.code === 'invalid_union' ? outer.errors.at(-1)?.[0] : undefined;
		const first = inner ? { ...inner, path: [...outer.path, ...inner.path] } : outer;
		throw new OpError(400, `bad_input: data.${first.path.join('.')}: ${first.message}`);
	}
	if (kind === 'timeline') checkFilm(read.data as z.infer<typeof KINDS.timeline>);
	if (kind !== 'program') return;
	const { type, passes, apart, params, face } = read.data as z.infer<typeof KINDS.program>;
	const own: Record<string, string> = { shade: 'surface.wgsl', look: 'light.wgsl' };
	const wants = [own[type] ?? 'src/lib.rs', ...passes.map((p) => p.file)];
	const missing = wants.find((file) => !files[file]);
	if (missing) throw new OpError(400, `bad_input: a program like this has a file ${missing}`);
	if (type === 'look' && !passes.length)
		throw new OpError(400, 'bad_input: data.passes: a look has at least the pass that is shown');
	if (type === 'face' && !face)
		throw new OpError(400, 'bad_input: data.face: what it is for, and an example of its data');
	if (apart && !params[apart])
		throw new OpError(400, `bad_input: data.apart: ${apart} is none of data.params`);
}

/** Every document that this data links to. */
export function linksIn(value: unknown, found: Link[] = []): Link[] {
	if (Array.isArray(value)) for (const v of value) linksIn(v, found);
	else if (value && typeof value === 'object') {
		const { doc, at } = value as Partial<Link>;
		if (typeof doc === 'string' && typeof at === 'string') found.push({ doc, at });
		else for (const v of Object.values(value)) linksIn(v, found);
	}
	return found;
}
