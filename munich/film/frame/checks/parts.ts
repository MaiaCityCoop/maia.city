// Is everything there that every episode has, in its order and its length: before and after, the
// sections of the frame, the final scene, the cliffhanger, the promise of the title.
import type { Section } from '../types';
import { clock } from '../words';
import { type Look, type Problem, quote } from './look';

const round = (n: number) => Math.round(n * 10) / 10;

export function* opening({ form }: Look): Generator<Problem> {
	const { before, after } = form;
	const rule = 'no-before';
	const where = 'before and after';
	if (!before?.says || !before.evidence)
		yield {
			...{ rule, where },
			says: 'The before is missing: which broken state was kept, and in which picture or version can one see it?'
		};
	else if (!after?.says || !after.evidence)
		yield { rule, where, says: 'The after is missing: how does the same spot look at the end?' };
	else {
		const look = ({ layers, mix = {}, world = {} }: typeof before) =>
			JSON.stringify([layers, mix, world]);
		if (look(before) === look(after))
			yield {
				rule,
				where,
				says: 'Before and after are the same picture: nothing sets them apart.'
			};
	}
}

/** The sections as they come in the film, each with its seconds. */
function runs({ film, starts }: Look) {
	const list: { part: string; from: number; lasts: number; shots: number[] }[] = [];
	film.shots.forEach((shot, i) => {
		const last = list.at(-1);
		if (last?.part === shot.part) {
			last.lasts += shot.lasts;
			last.shots.push(i);
		} else list.push({ part: shot.part, from: starts[i]!, lasts: shot.lasts, shots: [i] });
	});
	return list;
}

export function* sections(look: Look): Generator<Problem> {
	const { frame, written, lasts } = look;
	const own = frame.sections.filter((s) => !s.inside);
	const found = runs(look);
	const order = found.map((r) => r.part);
	const names = own.map((s) => s.id);
	const known = new Set([...frame.also, ...frame.sections.flatMap((s) => s.holds)]);
	if (order.join() !== names.join())
		yield {
			...{ rule: 'order', where: 'the film' },
			says: `The sections come as ${order.join(', ')}. This frame wants ${names.join(', ')}, each once.`
		};
	for (const shot of written)
		for (const thing of shot.shows ?? [])
			if (!known.has(thing))
				yield {
					...{ rule: 'unknown', where: shot.id },
					says: `The frame knows nothing called ${quote(thing)}. It knows ${[...known].join(', ')}.`
				};
	for (const run of found) {
		const section = own.find((s) => s.id === run.part);
		if (!section || section.id === 'final') continue;
		yield* one(section, run, look, lasts);
	}
}

function* one(
	section: Section,
	run: ReturnType<typeof runs>[number],
	{ written }: Look,
	lasts: number
): Generator<Problem> {
	const { id, name, must, begins } = section;
	const [least, most] = section.seconds;
	if (run.lasts < least || run.lasts > most)
		yield {
			...{ rule: 'section-length', where: id },
			says: `"${name}" lasts ${round(run.lasts)} seconds. It needs ${least} to ${most}.`
		};
	const share = run.from / lasts;
	if (begins && (share < begins[0] || share > begins[1]))
		yield {
			...{ rule: 'section-place', where: id },
			says: `"${name}" begins at ${clock(run.from)}, after ${Math.round(share * 100)} percent of the film. It belongs between ${begins[0] * 100} and ${begins[1] * 100} percent.`
		};
	for (const thing of section.holds)
		if (!run.shots.some((i) => written[i]!.shows?.includes(thing)))
			yield {
				...{ rule: 'section-holds', where: id },
				says: `No shot of "${name}" shows its ${thing}. ${must}`
			};
}

export function* ending(look: Look): Generator<Problem> {
	const { form, film, frame, said } = look;
	const where = 'the final scene';
	const section = frame.sections.find((s) => s.id === 'final')!;
	const [least, most] = section.seconds;
	const { lasts, keys } = form.final;
	const shots = film.shots.filter((s) => s.part === 'final');
	if (shots.length !== 1)
		yield {
			...{ rule: 'final-cut', where },
			says: `The final scene is cut into ${shots.length} shots. It is one shot without a cut.`
		};
	if (lasts < least || lasts > most)
		yield {
			...{ rule: 'final-length', where },
			says: `The final scene lasts ${lasts} seconds. It needs ${least} to ${most}, for the whole film leads to it.`
		};
	const end = keys.at(-1)!.eye;
	const back = [keys[0]!, form.fixed].map(({ eye }) =>
		Math.hypot(eye[0] - end[0], eye[1] - end[1], eye[2] - end[2])
	);
	if (keys.length > 1 && Math.min(...back) > frame.film.final.back)
		yield {
			...{ rule: 'final-end', where },
			says: `The camera ends ${Math.round(Math.min(...back))} metres from where it began. Bring it back to the first picture of the shot or of the film.`
		};
	const words = said
		.filter((c) => look.film.shots[c.shot]!.part === 'final')
		.reduce((n, c) => n + c.text.split(' ').length, 0);
	if (words > frame.film.final.words)
		yield {
			...{ rule: 'final-words', where },
			says: `The final scene has ${words} words. It may have ${frame.film.final.words}; let us look.`
		};
}

export function* cliffhanger({ form, frame }: Look): Generator<Problem> {
	const rule = 'no-cliffhanger';
	const where = 'the cliffhanger';
	const { wrong, place, question, lasts } = form.next;
	const [least, most] = frame.sections.find((s) => s.inside)!.seconds;
	if (!wrong)
		yield { rule, where, says: 'There is no cliffhanger: what in the last picture is not right?' };
	if (!place) yield { rule, where, says: 'The cliffhanger leads nowhere: which place comes next?' };
	if (!question.endsWith('?'))
		yield { rule, where, says: 'The cliffhanger opens no question for the next episode.' };
	if (lasts < least || lasts > most)
		yield {
			...{ rule, where },
			says: `The cliffhanger takes the last ${lasts} seconds of the final scene. It needs ${least} to ${most}.`
		};
}

/** What the title promises is really seen, and so is the one thing that could be. */
export function* promise({ form, written }: Look): Generator<Problem> {
	const rule = 'promise';
	const where = 'the title';
	if (!form.promises.length)
		yield {
			rule,
			where,
			says: 'Which words of the title promise something, and which shot shows it?'
		};
	for (const { words, shot } of form.promises) {
		if (!form.title.includes(words))
			yield {
				...{ rule, where },
				says: `The title does not say ${quote(words)}, so it does not promise it.`
			};
		if (!written.some((s) => s.id === shot))
			yield {
				...{ rule, where },
				says: `The title promises ${quote(words)}, and no shot shows it: there is no shot named ${shot}.`
			};
	}
	const { signature } = form.senses;
	for (const [what, shot] of [
		['The seed of what could be', form.whose.seed.shot],
		['The signature shot', signature.shot]
	] as const)
		if (!written.some((s) => s.id === shot))
			yield {
				rule: 'unseen',
				where: shot,
				says: `${what} is never seen: no shot is named ${shot}.`
			};
}
