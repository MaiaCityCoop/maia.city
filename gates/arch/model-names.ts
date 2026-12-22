// api/config.ts is the model registry. Counts string literals in api,
// scripts, mods and src outside api/config.ts that name a model (a family such as qwen, llama,
// gpt-, claude-opus|sonnet|haiku, gemini, mistral, deepseek, gemma, glm-, whisper, or a text-embedding model).
// Read config.ai or config.embed instead. Must be 0.
import { code, files, report, text } from './lib';

const MODEL =
	/(['"`])(?:(?!\1)[^\n\\]|\\.)*\b(?:qwen\d|llama|gpt-\d|gpt-4o|claude-(?:opus|sonnet|haiku|fable|instant|\d)|gemini-|mistral|deepseek|gemma-|glm-\d|whisper|text-embedding)(?:(?!\1)[^\n\\]|\\.)*\1/gi;
const found: string[] = [];
for (const path of files('api', 'scripts', 'mods', 'src')) {
	if (!/\.(ts|svelte)$/.test(path) || path.endsWith('.test.ts') || path === 'api/config.ts')
		continue;
	const src = code(text(path));
	for (const m of src.matchAll(MODEL)) {
		found.push(
			`${path}:${src.slice(0, m.index).split('\n').length} names a model (${m[0]}) outside api/config.ts: read config.ai or config.embed (rule 58).`
		);
	}
}
report(found);
