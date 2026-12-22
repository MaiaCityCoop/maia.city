// The one walk over the frontend (rules 29, 34, 36 to 39). Every
// measure in that slice reads the same files the same way: src, without built assets, comments kept
// so a line number is the file's own. Not a gate by itself. The files come from lib.ts.
import { files, lineOf, report as print, text } from './lib';

export type Source = { path: string; text: string; lineOf: (offset: number) => number };

/** The frontend's sources: .svelte, .css and .ts under src (tests and src/lib/assets aside). */
export const frontend = (exts = /\.(svelte|css|ts)$/): Source[] =>
	files('src')
		.filter((p) => exts.test(p) && !p.endsWith('.test.ts') && !p.startsWith('src/lib/assets/'))
		.map((path) => {
			const src = text(path);
			return { path, text: src, lineOf: lineOf(src) };
		});

/** Prints the count on stdout (the judge reads it) after each finding went to stderr. */
export const report = (findings: string[], rule: string) =>
	print(findings.map((f) => `${f} (${rule}).`));
