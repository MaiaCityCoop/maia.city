// One scene of a film as a finished short: filmed again upright from the same data, with its own
// title, first line and last line, its seconds from nought, and the city as it was in the long film.
import { mmOf } from '../../engine/lens/optics';
import type { Cue } from '../types';
import { frameOf } from './frames';
import type { Frame, Framed, FramedScene, FramedShot, Own, Shape } from './types';
import { lensOf, turned } from './upright';
import { cueOf, secondsOf } from './words';

type Placed = { shot: number; at: number; instead?: string };

/** Where a short's own line stands: in place of a line, or in the silence at that end. */
export function placeOf(
	film: Framed,
	scene: FramedScene,
	own: Own,
	end: 'first' | 'last',
	frame: Frame
) {
	const shots = film.shots.slice(scene.first, scene.first + scene.count);
	if (own.instead) {
		const id = `${film.id}-${own.instead}-line`;
		const shot = shots.findIndex((s) => s.cues.some((c) => c.id === id));
		if (shot >= 0) return { shot, at: shots[shot]!.cues.find((c) => c.id === id)!.at, instead: id };
	}
	if (end === 'first') return { shot: 0, at: frame.short.first };
	const last = shots.length - 1;
	return { shot: last, at: Math.max(shots[last]!.lasts - secondsOf(own.text, frame) - 0.4, 0) };
}

/** Seconds a line has at a place before the next line, the end of the shot or the one before it. */
export function roomAt(shots: readonly FramedShot[], { shot, at, instead }: Placed): number {
	const { cues, lasts } = shots[shot]!;
	const others = cues.filter((c) => c.id !== instead);
	if (others.some((c) => c.at <= at && c.at + c.lasts > at)) return 0;
	return Math.min(lasts, ...others.filter((c) => c.at > at).map((c) => c.at)) - at;
}

function upright(shot: FramedShot, shape: Shape, cues: Cue[]): FramedShot {
	const { upright: own, subject, take, ...rest } = shot;
	const fov = shot.keys[0]?.fov;
	const keys = own
		? turned(
				own.map((k) => ({ fov, ...k })),
				shape
			)
		: turned(shot.keys, shape, subject);
	const film = { ...rest, id: `${shot.id}-short`, cues, keys };
	if (!take?.lens) return take ? { ...film, take } : film;
	const lens = lensOf(take.lens, shape);
	// A camera of its own that names an angle has a lens of its own.
	if (own?.[0]?.fov !== undefined) lens.mm = mmOf(keys[0]!.fov!);
	return { ...film, take: { ...take, lens } };
}

export function short(film: Framed, name: string, frame: Frame = frameOf(film.frame)): Framed {
	const scene = film.scenes.find((s) => s.id === name);
	if (!scene)
		throw new Error(`no scene named ${name}; there are ${film.scenes.map((s) => s.id).join(', ')}`);
	const { shape, covered } = frame.short;
	const id = `${film.id}-${scene.id}-short`;
	const again = (cue: string) => `${cue}-short`;
	const own = (['first', 'last'] as const).map((end) => ({
		...{ id: `${id}-${end}`, text: scene.short[end].text },
		place: placeOf(film, scene, scene.short[end], end, frame)
	}));
	const shots = film.shots.slice(scene.first, scene.first + scene.count).map((shot, n) => {
		const mine = own.filter((o) => o.place.shot === n);
		const cues = [
			...shot.cues
				.filter((c) => !mine.some((o) => o.place.instead === c.id))
				.map((c) => ({ ...c, id: again(c.id) })),
			...mine.map((o) => cueOf(o.id, [o.place.at, o.text], frame))
		];
		return upright(
			shot,
			shape,
			cues.sort((a, b) => a.at - b.at)
		);
	});
	/** A line that was replaced asks or answers through the one that stands there now. */
	const now = (cue: string) => own.find((o) => o.place.instead === cue)?.id ?? again(cue);
	const { question } = scene;
	const asks = { text: question.text, opens: now(question.opens), closes: now(question.closes) };
	const great = film.loops[0];
	return {
		...{ id, title: scene.title, frame: film.frame, draft: film.draft, shape, subtitles: covered },
		...{ stake: film.stake, hook: asks.text, cliffhanger: great?.question ?? '' },
		loops: [
			{
				...{ id: `${id}-question`, question: asks.text },
				...{ opens: asks.opens, closes: asks.closes }
			},
			...(great ? [{ id: `${id}-film`, question: great.question, opens: `${id}-last` }] : [])
		],
		...{ shots, senses: film.senses, stays: film.stays },
		scenes: [{ ...scene, question: asks, first: 0, from: 0, to: scene.to - scene.from }]
	};
}
