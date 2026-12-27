// Form and frame become an episode the player can play. The frame makes the before and after and the
// final scene by itself; everything between comes from the scenes. Nothing is left to chance: the
// same form gives the same film.
import { fovOf } from '../../engine/lens/optics';
import type { Layer, Loop, Mix } from '../types';
import { inherit } from '../worldof';
import { frameOf, nameOf } from './frames';
import type { Form, Frame, Framed, FramedScene, FramedShot, SceneForm, ShotForm } from './types';
import { cueOf } from './words';

export const shotId = (form: Form, scene: string, shot: string) => `${form.id}-${scene}-${shot}`;
/** The id of a line: its name, or its shot and its place in it. */
export const cueId = (form: Form, scene: string, shot: string, n: number, name?: string) =>
	`${form.id}-${name ?? `${scene}-${shot}-${n + 1}`}-line`;

/** Every part a shot shows is named with its version; a part nobody pinned is the newest. */
const pinned = (layers: readonly Layer[], mix: Mix): Mix => ({
	...Object.fromEntries(layers.map((l) => [l, 'newest'])),
	...mix
});

/** The three shots from the one camera that does not move. */
function opening({ before, after, fixed }: Form, { opening: lasts }: Frame): ShotForm[] {
	if (!before || !after) return [];
	const from = (id: 'before' | 'after' | 'again', state: typeof before): ShotForm => ({
		...{ id, lasts: lasts[id], picture: state.says, keys: [fixed], part: 'before-after' },
		...{ layers: state.layers, mix: state.mix, world: state.world, missing: state.missing },
		...{
			take: { carried: { how: 'tripod' }, ...state.take },
			shows: [id === 'after' ? id : 'before']
		}
	});
	return [from('before', before), from('after', after), from('again', before)];
}

/** The one shot at the end, with the cliffhanger's line in its last seconds. */
function final({ final: shot, next }: Form): ShotForm {
	const lines = [...(shot.lines ?? [])];
	if (next.line) lines.push([shot.lasts - next.lasts + 0.5, next.line, 'next']);
	return { ...shot, id: 'final', part: 'final', shows: ['all', ...(shot.shows ?? [])], lines };
}

/** All shots of a scene, with those the frame adds to the first and the last one. */
export const shotsOf = (form: Form, frame: Frame, scene: SceneForm): ShotForm[] => [
	...(scene === form.scenes[0] ? opening(form, frame) : []),
	...scene.shots,
	...(scene === form.scenes.at(-1) ? [final(form)] : [])
];

function framed(
	form: Form,
	frame: Frame,
	scene: SceneForm,
	shot: ShotForm,
	at: number
): FramedShot {
	const { lines = [], part, from, layers, world, take, mix, picture, ...rest } = shot;
	Reflect.deleteProperty(rest, 'shows');
	Reflect.deleteProperty(rest, 'missing');
	const shown = layers ?? form.after?.layers ?? [];
	const cues = lines.map((l, n) => cueOf(cueId(form, scene.id, shot.id, n, l[2]), l, frame));
	const base = inherit(form.world, {
		...{ ...rest, id: shotId(form, scene.id, shot.id), place: shot.place ?? scene.place },
		...{ layers: shown, mix: pinned(shown, { ...form.pins, ...mix }), take },
		world: { ...scene.world, ...world },
		cues: cues.sort((a, b) => a.at - b.at)
	});
	// The player knows no lens yet, so its angle also stands in the keys.
	const mm = base.take.lens?.mm;
	const keys = base.keys.map((k) => (typeof mm === 'number' ? { ...k, fov: fovOf(mm) } : k));
	const where = { part: part ?? scene.part, scene: scene.id, from: from ?? at };
	return { ...base, ...where, keys, picture };
}

export function make(form: Form, frame: Frame = frameOf(form.frame)): Framed {
	const line = (name: string) => `${form.id}-${name}-line`;
	const shots: FramedShot[] = [];
	const scenes: FramedScene[] = [];
	let at = 0;
	for (const scene of form.scenes) {
		const { shots: _, world: __, question, short, ...rest } = scene;
		const [first, from] = [shots.length, at];
		for (const shot of shotsOf(form, frame, scene)) {
			shots.push(framed(form, frame, scene, shot, at));
			at += shot.lasts;
		}
		scenes.push({
			...{ ...rest, first, count: shots.length - first, from, to: at },
			question: { ...question, opens: line(question.opens), closes: line(question.closes) },
			short
		});
	}
	const cues = new Set(shots.flatMap((s) => s.cues.map((c) => c.id)));
	const loops: Loop[] = form.questions
		.filter((q) => ['film', 'small', 'next'].includes(q.kind))
		.map((q) => ({
			...{ id: `${form.id}-${q.id}`, question: q.text, opens: line(q.opens) },
			...(q.closes ? { closes: line(q.closes) } : {})
		}));
	return {
		...{ id: form.id, title: form.title, frame: nameOf(frame), draft: form.draft, shape: [16, 9] },
		stake: `${form.want.says} ${form.price.says}`,
		hook: form.questions.find((q) => q.kind === 'film')?.text ?? '',
		cliffhanger: `${form.next.wrong} ${form.next.question}`.trim(),
		loops: loops.filter((l) => cues.has(l.opens)),
		...{ shots, scenes, senses: form.senses },
		stays: form.questions.filter((q) => q.kind === 'series' || q.kind === 'life')
	};
}
