// I-316: form controls whose font could fall under 16px, which makes iOS Safari zoom into them
// when focused and stay zoomed. Reads every style in src (Svelte <style> blocks and .css files) and
// lists each rule that targets an input, select or textarea (by element, or by a class written on
// one in the same file) and sets a font-size under 16px or resets the size with the `font`
// shorthand. The one rule in brand.css that inherits the font for fields is
// allowed: the 16px size follows it. Run directly, it prints the findings and their count.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BRAND = 'src/lib/brand/brand.css';

const files = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const path = join(dir, e.name);
		if (e.isDirectory()) return files(path);
		return /\.(svelte|css)$/.test(e.name) ? [path] : [];
	});

const styles = (path: string, source: string) =>
	path.endsWith('.css')
		? source
		: [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

// Classes written on a form control in this file's markup.
export const fieldClasses = (source: string) =>
	new Set(
		[...source.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)]
			.flatMap((tag) => [...tag[0].matchAll(/\bclass="([^"{}]*)"|\bclass:([\w-]+)/g)])
			.flatMap((m) => (m[1] ?? m[2]).split(/\s+/))
			.filter(Boolean)
	);

// Is a font size at least 16px? px and rem (16px root) are judged; max(16px, ...) holds by itself;
// anything relative (em, %, smaller) could fall under it.
export const bigEnough = (value: string) => {
	const v = value.trim();
	if (/^max\(\s*16px\b/.test(v)) return true;
	const m = /^([\d.]+)(px|rem)$/.exec(v);
	if (!m) return false;
	return Number(m[1]) * (m[2] === 'rem' ? 16 : 1) >= 16;
};

const ELEMENT = /(?:^|[\s>+~(,])(input|select|textarea)\b/;

// Does one selector part (between commas) end on a form control?
const onField = (part: string, classes: Set<string>) => {
	const last =
		part
			.trim()
			.split(/[\s>+~]+/)
			.pop() ?? '';
	if (/::?placeholder/.test(last)) return false;
	return (
		ELEMENT.test(` ${last}`) || [...last.matchAll(/\.([\w-]+)/g)].some((c) => classes.has(c[1]))
	);
};

// The declarations of one rule that could make a field smaller than 16px.
const smallDecls = (path: string, selector: string, body: string) =>
	body
		.split(';')
		.map((decl) => {
			const [prop, ...rest] = decl.split(':');
			return { name: prop?.trim(), value: rest.join(':') };
		})
		.filter(({ name, value }) => {
			if (name === 'font') return path !== BRAND;
			return name === 'font-size' && !bigEnough(value);
		})
		.map(({ name, value }) => `${path}: ${selector} { ${name}:${value} }`);

const inFile = (path: string) => {
	const source = readFileSync(path, 'utf8');
	const classes = fieldClasses(source);
	const css = styles(path, source).replace(/\/\*[\s\S]*?\*\//g, '');
	return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.map((rule) => ({ selector: rule[1].trim(), body: rule[2] }))
		.filter(({ selector }) => !selector.startsWith('@'))
		.filter(({ selector }) => selector.split(',').some((part) => onField(part, classes)))
		.flatMap(({ selector, body }) => smallDecls(path, selector, body));
};

export const smallFields = (root = 'src'): string[] => files(root).flatMap(inFile);

if (import.meta.main) {
	const found = smallFields();
	for (const f of found) console.error(f);
	console.log(found.length);
}
