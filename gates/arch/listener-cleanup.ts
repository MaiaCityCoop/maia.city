// What a component starts it also stops. Counts, per file in src, every
// addEventListener without a removeEventListener (or an AbortSignal passed as `signal`), every
// setInterval without a clearInterval, and every new EventSource or WebSocket without a .close().
// A page-wide listener belongs on <svelte:window> or <svelte:document>, which Svelte removes.
// Must be 0.
import { frontend, report } from './frontend-files';

const PAIRS: [start: RegExp, stop: RegExp, what: string, fix: string][] = [
	[
		/\baddEventListener\s*\(/g,
		/\bremoveEventListener\s*\(|\bsignal\s*[:,}]/g,
		'addEventListener',
		'remove it on destroy, pass an AbortSignal, or use <svelte:window>/<svelte:document>'
	],
	[/\bsetInterval\s*\(/g, /\bclearInterval\s*\(/g, 'setInterval', 'clear it on destroy'],
	[
		/\bnew\s+(?:EventSource|WebSocket)\s*\(/g,
		/\.close\s*\(/g,
		'a stream',
		'close it when the component or subscription ends'
	]
];

const findings: string[] = [];
for (const { path, text, lineOf } of frontend()) {
	for (const [start, stop, what, fix] of PAIRS) {
		const starts = [...text.matchAll(start)];
		const stops = text.match(stop)?.length ?? 0;
		for (const m of starts.slice(stops))
			findings.push(`${path}:${lineOf(m.index)} ${what} is never undone: ${fix}`);
	}
}
report(findings, 'rule 29');
