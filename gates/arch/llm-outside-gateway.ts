// api/ai.ts is the only file that talks to a model, and ask() the only
// way to chat. Counts, in api, scripts, mods and src outside api/ai.ts: OpenAI-style client calls
// (chat.completions, embeddings.create, audio.transcriptions), model endpoint paths
// (/chat/completions, /embeddings, /audio/transcriptions), an attested connection of its own
// (connectAci, aci.fetch) and a gateway's .chat({ ... }) called directly. Call ask(), or the
// embeddings and transcription functions of api/ai.ts, instead. Must be 0.
import { code, files, report, text } from './lib';

const SHAPES: [RegExp, string][] = [
	[
		/\.(chat\.completions|embeddings|audio\.transcriptions|responses)\.create\b/g,
		'a model client call'
	],
	[/['"`][^'"`\n]*\/(chat\/completions|embeddings|audio\/transcriptions)\b/g, 'a model endpoint'],
	[/\bconnectAci\b|\baci\.fetch\b/g, 'an attested connection of its own'],
	[/\.chat\(\s*\{/g, "a gateway's chat called directly"]
];
const found: string[] = [];
for (const path of files('api', 'scripts', 'mods', 'src')) {
	if (!/\.(ts|svelte)$/.test(path) || path.endsWith('.test.ts') || path === 'api/ai.ts') continue;
	const src = code(text(path));
	for (const [re, what] of SHAPES)
		for (const m of src.matchAll(re)) {
			found.push(
				`${path}:${src.slice(0, m.index).split('\n').length} makes ${what} outside api/ai.ts: use ask() or the gateway functions of api/ai.ts (rule 52).`
			);
		}
}
report(found);
