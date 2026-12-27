// Reads a filled form as a stern first viewer would and says in plain sentences what is missing.
//
//   bun munich/film/frame/check.ts lake     the film in time, what to build, what to write
import { frameOf } from './frames';
import { cliffhanger, ending, opening, promise, sections } from './checks/parts';
import { alone, chain } from './checks/scenes';
import { cuts, facts, light, questions, still, words } from './checks/telling';
import { lookAt, type Problem } from './checks/look';
import type { Form, Frame } from './types';
import { clock, wordsIn } from './words';

export type { Problem };

const CHECKS = [
	...[opening, sections, ending, cliffhanger, promise],
	...[words, facts, cuts, light, questions, still],
	...[chain, alone]
];

/** Everything that is wrong with a form, in the frame it names. No problem, no line. */
export function check(form: Form, frame: Frame = frameOf(form.frame)): Problem[] {
	const look = lookAt(form, frame);
	return CHECKS.flatMap((one) => [...one(look)]);
}

/** What the city still has to learn before the film can be shot, each with the shots that need it. */
export function missing(form: Form, frame: Frame = frameOf(form.frame)): Map<string, string[]> {
	const { written } = lookAt(form, frame);
	const list = new Map<string, string[]>();
	for (const { id, missing: what } of written)
		if (what) list.set(what, [...(list.get(what) ?? []), id]);
	return list;
}

function report(form: Form): boolean {
	const { film, said, lasts } = lookAt(form, frameOf(form.frame));
	const words = said.reduce((n, c) => n + wordsIn(c.text), 0);
	console.log(`${form.title}${form.draft ? ' (draft)' : ''}: ${clock(lasts)}, ${words} words\n`);
	for (const s of film.scenes)
		console.log(`${clock(s.from).padStart(5)}  ${String(s.to - s.from).padStart(3)} s  ${s.title}`);
	console.log('\nStill to build:');
	for (const [what, shots] of missing(form)) console.log(`- ${what} (${shots.join(', ')})`);
	const problems = check(form);
	console.log(problems.length ? '\nStill to write:' : '\nThe form is complete.');
	for (const { where, says } of problems) console.log(`- ${where}: ${says}`);
	return problems.length === 0;
}

if (import.meta.main) {
	const name = process.argv[2] ?? '';
	const file: Record<string, Form> = await import(`./forms/${name}`).catch(() => ({}));
	const form = file[name];
	if (!form) console.log(`There is no form named "${name}" in munich/film/frame/forms.`);
	process.exit(form && report(form) ? 0 : 1);
}
