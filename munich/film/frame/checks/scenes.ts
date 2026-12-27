// The scenes: how they hang together in the film, and whether each of them stands alone as a short
// for somebody who has never heard of Maia.
import type { FramedScene, FramedShot, SceneForm, Shape } from '../types';
import { placeOf, roomAt } from '../short';
import { clock, secondsOf } from '../words';
import { uprightFov } from '../upright';
import { fovAt, type Look, lineOf, type Problem, quote, whenIs } from './look';

const plain = (text: string) =>
	text
		.toLowerCase()
		.replace(/[^\p{L}\d]+/gu, ' ')
		.trim();

export function* chain(look: Look): Generator<Problem> {
	const { form, frame, film, lasts } = look;
	const where = 'the film';
	const [few, many] = frame.film.scenes;
	const [least, most] = frame.film.seconds;
	const count = form.scenes.length;
	if (count < few || count > many)
		yield {
			rule: 'scenes',
			where,
			says: `The film has ${count} scenes. It needs ${few} to ${many}.`
		};
	if (lasts < least || lasts > most)
		yield {
			...{ rule: 'film-length', where },
			says: `The film lasts ${clock(lasts)}. It needs ${clock(least)} to ${clock(most)}.`
		};
	for (const [i, s] of form.scenes.entries()) {
		const before = form.scenes[i - 1];
		const joined = before ? frame.joins : ['opens'];
		if (!joined.includes(s.joined))
			yield {
				...{ rule: 'joined', where: s.id },
				says: `The scene ${s.id} is joined by ${quote(s.joined)}. Say ${joined.join(' or ')}, or it can be cut.`
			};
		if (before && plain(before.place) === plain(s.place) && plain(before.light) === plain(s.light))
			yield {
				...{ rule: 'same-scene', where: s.id },
				says: `The scenes ${before.id} and ${s.id} have the same place and the same light. Change one of them.`
			};
	}
	for (const beat of frame.beats) {
		const scene = form.scenes.find((s) => s.beat === beat.id);
		const at = scene && whenIs(look, scene.turn, scene.id);
		const share = (at ?? -1) / lasts;
		if (share >= beat.within[0] && share <= beat.within[1]) continue;
		const [from, to] = beat.within.map((x) =>
			clock(x * film.shots.reduce((n, s) => n + s.lasts, 0))
		);
		yield {
			...{ rule: 'beat', where: scene?.id ?? where },
			says: `${beat.says[0]!.toUpperCase()}${beat.says.slice(1)} ${at === undefined ? 'in no scene' : `at ${clock(at)}`}. It belongs between ${from} and ${to}.`
		};
	}
}

function* asks(look: Look, s: SceneForm, at: FramedScene): Generator<Problem> {
	const where = s.id;
	const rule = 'scene-question';
	const { text, opens, closes } = s.question;
	const [asked, answered] = [lineOf(look, opens), lineOf(look, closes)];
	if (!text.endsWith('?'))
		yield { rule, where, says: `The scene ${s.id} has no question of its own.` };
	if (asked?.scene !== s.id)
		yield {
			rule,
			where,
			says: `The scene ${s.id} does not ask its question: no line of it is named ${opens}.`
		};
	if (answered?.scene !== s.id)
		yield {
			...{ rule, where },
			says: answered
				? `${quote(text)} is answered only in the scene ${answered.scene}. Alone, ${s.id} leaves people with nothing.`
				: `${quote(text)} is never answered: no line is named ${closes}.`
		};
	else if (asked && answered.from <= asked.from)
		yield { rule, where, says: `${quote(text)} is answered as soon as it is asked.` };
	const turn = whenIs(look, s.turn, s.id);
	if (turn === undefined || turn < at.from || turn >= at.to)
		yield {
			...{ rule: 'scene-turn', where },
			says: `The scene ${s.id} does not turn: it has no line and no shot named ${s.turn}.`
		};
	if (!s.fresh.what || !s.fresh.evidence)
		yield {
			...{ rule: 'scene-fresh', where },
			says: `What does the city have at the end of ${s.id} that it did not have before, and where can one see it?`
		};
}

/** Words that lean on something said before. */
function leaning(text: string, { frame }: Look): string | undefined {
	const said = ` ${plain(text)} `;
	const first = frame.words.leansFirst.find((w) => said.startsWith(` ${w} `));
	return first ?? frame.words.leans.find((w) => said.includes(` ${w} `));
}

function* ends(look: Look, s: SceneForm, at: FramedScene): Generator<Problem> {
	const { frame, film, said } = look;
	const where = s.id;
	const { first, last } = s.short;
	if (!last.text || !s.answer)
		yield {
			...{ rule: 'scene-end', where },
			says: `The scene ${s.id} has no end of its own: ${s.answer ? 'which last line closes the short' : 'what do we really see as its answer'}?`
		};
	const leans = leaning(first.text, look);
	if (!first.text || leans)
		yield {
			...{ rule: 'scene-first', where },
			says: leans
				? `The short of ${s.id} begins with ${quote(first.text)}. ${quote(leans)} leans on something nobody has seen.`
				: `The short of ${s.id} has no first line.`
		};
	for (const c of said.filter((c) => c.scene === s.id)) {
		const word = frame.words.leans.find((w) => ` ${plain(c.text)} `.includes(` ${w} `));
		if (word)
			yield {
				...{ rule: 'scene-first', where },
				says: `${quote(c.text)} says ${quote(word)}. In the short nobody has seen what came before.`
			};
	}
	const shots = film.shots.slice(at.first, at.first + at.count);
	for (const end of ['first', 'last'] as const) {
		const own = s.short[end];
		if (!own.text) continue;
		const place = placeOf(film, at, own, end, frame);
		const room = roomAt(shots, place);
		const needs = Math.ceil(secondsOf(own.text, frame) * 100) / 100;
		if (own.instead && !place.instead)
			yield {
				...{ rule: `scene-${end}`, where },
				says: `The ${end} line of ${s.id} should replace ${own.instead}, and no line of the scene has that name.`
			};
		else if (needs > room + 1e-6)
			yield {
				...{ rule: `scene-${end}`, where },
				says: `The ${end} line of ${s.id} needs ${needs} seconds and has ${Math.max(room, 0).toFixed(1)}. Shorten it, or name the line it replaces.`
			};
		const edge = end === 'first' ? place.shot === 0 && place.at <= 2 : place.shot === at.count - 1;
		if (!edge)
			yield {
				...{ rule: `scene-${end}`, where },
				says: `The ${end} line of ${s.id} is not its ${end} thing: it stands at the wrong end of the scene.`
			};
	}
}

export function* alone(look: Look): Generator<Problem> {
	const { form, frame, film, said } = look;
	const [least, most] = frame.scene.seconds;
	for (const [i, s] of form.scenes.entries()) {
		const at = film.scenes[i]!;
		const lasts = Math.round((at.to - at.from) * 10) / 10;
		if (lasts < least || lasts > most)
			yield {
				...{ rule: 'scene-length', where: s.id },
				says: `The scene ${s.id} lasts ${lasts} seconds. A scene needs ${least} to ${most}.`
			};
		if (!s.title || s.title === form.title)
			yield {
				rule: 'scene-title',
				where: s.id,
				says: `The short of ${s.id} needs a title of its own.`
			};
		yield* asks(look, s, at);
		yield* ends(look, s, at);
		for (const c of said.filter((c) => c.scene === s.id && c.text.length > frame.short.letters))
			yield {
				...{ rule: 'long-line', where: s.id },
				says: `${quote(c.text)} has ${c.text.length} letters. On a phone more than ${frame.short.letters} cover the picture.`
			};
		for (const shot of film.shots.slice(at.first, at.first + at.count)) {
			const widest = Math.round(opened(shot, frame.short.shape));
			if (widest > frame.short.widest)
				yield {
					...{ rule: 'too-wide', where: shot.id },
					says: `Upright, ${shot.id} would open ${widest} degrees and bend its edges. Give it an upright camera or a longer lens.`
				};
		}
	}
}

/** The angle a shot opens when it is turned upright, with its own camera or the one worked out. */
function opened(shot: FramedShot, shape: Shape): number {
	const wide = shot.upright
		? shot.upright.map((k) => k.fov ?? fovAt(shot, 0))
		: [fovAt(shot, 0), fovAt(shot, shot.lasts)];
	return uprightFov(Math.max(...wide), shape);
}
