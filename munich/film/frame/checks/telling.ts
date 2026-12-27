// How it is told: words for the seconds, cuts, questions that open and close in time, and no minute
// in which nothing changes.
import { DAY, sunAt } from '../../../engine/sun';
import { hourAt } from '../../path';
import { clock, secondsOf, wordsIn } from '../words';
import { framing, type Look, lineOf, type Problem, quote, whenIs } from './look';

export function* words(look: Look): Generator<Problem> {
	const { film, frame, said, lasts, starts } = look;
	const { film: rule } = frame;
	for (const [i, shot] of film.shots.entries())
		for (const [n, cue] of shot.cues.entries()) {
			const until = shot.cues[n + 1]?.at ?? shot.lasts;
			if (cue.at + cue.lasts <= until + 1e-6) continue;
			const has = Math.round((until - cue.at) * 10) / 10;
			yield {
				...{ rule: 'words', where: shot.id },
				says: `${quote(cue.text)} at ${clock(starts[i]! + cue.at)} needs ${Math.ceil(secondsOf(cue.text, frame) * 10) / 10} seconds and has ${has}.`
			};
		}
	const [least, most] = rule.words;
	const count = said.reduce((n, c) => n + wordsIn(c.text), 0);
	const where = 'the film';
	if (count < least || count > most)
		yield {
			...{ rule: 'word-count', where },
			says: `The film has ${count} words. It needs ${least} to ${most}.`
		};
	const talks = said.reduce((n, c) => n + c.to - c.from, 0) / lasts;
	if (talks > rule.talks)
		yield {
			...{ rule: 'talks', where },
			says: `Maia speaks for ${Math.round(talks * 100)} percent of the film. At most ${rule.talks * 100}, so that one can look.`
		};
	const { count: silences, seconds } = rule.silences;
	let [free, found] = [0, 0];
	for (const c of [...said, { from: lasts, to: lasts }]) {
		if (c.from - free >= seconds) found++;
		free = Math.max(free, c.to);
	}
	if (found < silences)
		yield {
			...{ rule: 'silences', where },
			says: `The film is silent ${found} times for ${seconds} seconds. It needs ${silences} silences.`
		};
	for (const c of said)
		for (const never of frame.words.never)
			if (new RegExp(`\\b${never}\\b`, 'i').test(c.text))
				yield {
					...{ rule: 'never', where: c.scene },
					says: `${quote(c.text)} says ${quote(never)}. Show it instead.`
				};
}

/** Every number Maia says was counted somewhere. */
export function* facts({ form, said }: Look): Generator<Problem> {
	const known = form.facts.filter((f) => f.evidence).map((f) => f.what);
	for (const c of said)
		for (const [number] of c.text.matchAll(/\d[\d,.:]*\d|\d/g))
			if (!known.some((k) => k.split(' ').includes(number)))
				yield {
					...{ rule: 'fact', where: c.scene },
					says: `Maia says ${number} in ${quote(c.text)}. Write into the facts where it was counted.`
				};
	if (!form.mishaps.length || form.mishaps.some((m) => !m.what || !m.evidence))
		yield {
			...{ rule: 'mishap', where: 'the mishaps' },
			says: 'What really broke while this place was built, and in which picture or log can one see it?'
		};
}

/** With the sun in its back a camera sees no shadow, and the city looks like a postcard. */
export function* light({ film, frame }: Look): Generator<Problem> {
	for (const shot of film.shots) {
		const { season, weather } = shot.world;
		const sun = sunAt(DAY[season], hourAt(shot, 0));
		const { from, high, with: other } = framing(shot, 0);
		if (weather !== 'clear' || sun.altitude < 2 || other || Math.abs(high) > 45) continue;
		// `from` counts from south over east, the sun clockwise from north.
		const behind = Math.abs(((180 - from - sun.azimuth + 900) % 360) - 180);
		if (behind >= frame.film.flat) continue;
		yield {
			...{ rule: 'flat-light', where: shot.id },
			says: `In ${shot.id} the sun stands behind the camera, and everything is lit flat. Go round to the other side.`
		};
	}
}

/** Two shots in a row that see as much from the same side look like a mistake. */
export function* cuts({ film, form, frame, starts, written }: Look): Generator<Problem> {
	const { size, turn } = frame.film.alike;
	const mm = form.world.take.lens?.mm;
	for (const shot of written)
		if (mm !== undefined && !shot.take?.lens?.mm && shot.keys.some((k) => k.fov !== undefined))
			yield {
				...{ rule: 'lens', where: shot.id },
				says: `The shot ${shot.id} names an angle in its keys, but this world films with one lens of ${mm} mm. Move the camera, or give the shot a lens of its own.`
			};
	for (const [i, next] of film.shots.entries()) {
		const shot = film.shots[i - 1];
		if (!shot || (shot.part === 'before-after' && next.part === 'before-after')) continue;
		const [a, b] = [framing(shot, shot.lasts), framing(next, 0)];
		if (a.with !== b.with) continue;
		const ratio = Math.max(a.tall, b.tall) / Math.min(a.tall, b.tall);
		const side = Math.abs(((a.from - b.from + 540) % 360) - 180);
		if (ratio >= size || side >= turn || Math.abs(a.high - b.high) >= turn) continue;
		yield {
			...{ rule: 'same-cut', where: next.id },
			says: `The cut at ${clock(starts[i]!)} goes from ${shot.id} to ${next.id}, and both see as much from the same side. Go closer, farther or round.`
		};
	}
}

export function* questions(look: Look): Generator<Problem> {
	const { form, frame, film, lasts } = look;
	for (const q of form.questions) {
		const [opens, closes] = [lineOf(look, q.opens), lineOf(look, q.closes)];
		const where = `the question ${q.id}`;
		if (!opens)
			yield {
				...{ rule: 'question', where },
				says: `${quote(q.text)} is never asked: no line is named ${q.opens}.`
			};
		else if (!frame.stays.includes(q.kind) && !closes)
			yield {
				...{ rule: 'left-open', where },
				says: `${quote(q.text)} is left open. Only the cliffhanger, the series and real life may do that.`
			};
		else if (closes && closes.from <= opens.from)
			yield {
				...{ rule: 'question', where },
				says: `${quote(q.text)} is answered before it is asked.`
			};
		if (q.kind !== 'film' || !opens || !closes) continue;
		const rule = 'great-question';
		if (opens.from > frame.film.asked)
			yield {
				...{ rule, where },
				says: `The great question opens at ${clock(opens.from)}. It has to be open by second ${frame.film.asked}.`
			};
		if (film.shots[closes.shot]!.part !== 'final')
			yield {
				...{ rule, where },
				says: `The great question is answered at ${clock(closes.from)}, before the final scene. After that nobody has a reason to stay.`
			};
	}
	for (const kind of ['film', 'next', 'series', 'life'] as const)
		if (form.questions.filter((q) => q.kind === kind).length !== 1)
			yield {
				...{ rule: 'question', where: 'the questions' },
				says: `The film needs exactly one question of the kind ${quote(kind)}.`
			};
	for (const [what, { line }] of [
		['What Maia wants', form.want],
		['What it costs if she fails', form.price]
	] as const) {
		const at = lineOf(look, line);
		if (at && at.from <= frame.film.wanted && lasts) continue;
		yield {
			...{ rule: 'want', where: 'the stake' },
			says: `${what} is ${at ? `said at ${clock(at.from)}` : 'never said'}. It has to be known by second ${frame.film.wanted}.`
		};
	}
}

/** Something changes when a scene begins or turns, a question opens or closes, the city changes. */
export function* still(look: Look): Generator<Problem> {
	const { form, film, frame, starts, lasts } = look;
	const moments = [0, lasts];
	const add = (name: string, scene?: string) => {
		const at = whenIs(look, name, scene);
		if (at !== undefined) moments.push(at);
	};
	form.scenes.forEach((s, i) => {
		moments.push(film.scenes[i]!.from);
		for (const name of [s.question.opens, s.question.closes, s.turn]) add(name, s.id);
	});
	for (const q of form.questions) for (const name of [q.opens, q.closes ?? '']) add(name);
	film.shots.forEach((shot, i) => {
		for (const change of shot.changes ?? []) moments.push(starts[i]! + change.at);
	});
	moments.sort((a, b) => a - b);
	for (const [i, at] of moments.entries()) {
		const next = moments[i + 1] ?? at;
		if (next - at <= frame.film.still) continue;
		yield {
			...{ rule: 'still-minute', where: clock(at) },
			says: `From ${clock(at)} to ${clock(next)} nothing changes: no question opens or closes, nothing turns. Cut it, or let something happen.`
		};
	}
}
