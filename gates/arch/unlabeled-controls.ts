// Every control has a name a screen reader can say. Parses each .svelte in
// src and counts every <button>, <a href> and element with role="button" or role="link" that has no
// aria-label, aria-labelledby or title and no text inside it (text, an {expression}, or a component
// other than Icon and Logo, which only draw). Give it aria-label, or words. Must be 0.
import { parse } from 'svelte/compiler';
import { frontend, report } from './frontend-files';

type Node = {
	type: string;
	name?: string;
	start: number;
	data?: string;
	attributes?: { type: string; name?: string; value?: unknown }[];
	fragment?: { nodes: Node[] };
	[k: string]: unknown;
};

const DRAW_ONLY = new Set(['Icon', 'Logo', 'svg']);
const attr = (n: Node, name: string) =>
	n.attributes?.find((a) => a.type === 'Attribute' && a.name === name);
const staticValue = (n: Node, name: string) => {
	const v = attr(n, name)?.value;
	if (!Array.isArray(v)) return null;
	return v
		.map((p: { type: string; data?: string }) => (p.type === 'Text' ? p.data : '{}'))
		.join('');
};
const isControl = (n: Node) =>
	n.type === 'RegularElement' &&
	(n.name === 'button' ||
		(n.name === 'a' && !!attr(n, 'href')) ||
		['button', 'link'].includes(staticValue(n, 'role') ?? ''));
const named = (n: Node) =>
	['aria-label', 'aria-labelledby', 'title'].some((a) => attr(n, a)) ||
	n.attributes?.some((a) => a.type === 'SpreadAttribute');

/** Whether anything under `n` gives it words. */
const speaks = (n: Node): boolean => {
	if (n.type === 'Text') return (n.data ?? '').trim() !== '';
	if (n.type === 'ExpressionTag' || n.type === 'RenderTag' || n.type === 'HtmlTag') return true;
	if (n.type === 'Component' && !DRAW_ONLY.has(n.name ?? '')) return true;
	if (n.type === 'RegularElement' && (n.name === 'svg' || attr(n, 'aria-hidden'))) return false;
	return children(n).some(speaks);
};
const children = (n: Node): Node[] => {
	const out: Node[] = [];
	for (const [k, v] of Object.entries(n)) {
		if (k === 'attributes' || k === 'metadata') continue;
		if (v && typeof v === 'object' && 'nodes' in v && Array.isArray(v.nodes)) out.push(...v.nodes);
	}
	return out;
};

const findings: string[] = [];
for (const { path, text, lineOf } of frontend(/\.svelte$/)) {
	const visit = (n: Node) => {
		if (isControl(n) && !named(n) && !children(n).some(speaks))
			findings.push(
				`${path}:${lineOf(n.start)} a <${n.name}> with no name: add aria-label or words`
			);
		children(n).forEach(visit);
	};
	(parse(text, { modern: true }).fragment.nodes as unknown as Node[]).forEach(visit);
}
report(findings, 'rule 37');
