// Shaders travel without their comments, and are the same shaders without them.
import { expect, test } from 'bun:test';
import { leanShaders } from '../page/lean';

const G = '/* glsl */ `';

test('comments go, and every other sign stays', () => {
	const from = `const A = ${G}\n// says why\n#define X 1 // one\n/** Two\n * lines. */\nfloat a = \${n / 2}.0; /* here */ float b;\n\n\`;`;
	expect(leanShaders(from)).toBe(
		`const A = ${G}\n\n#define X 1 \n \nfloat a = \${n / 2}.0;   float b;\n\n\`;`
	);
});

test('what is not a shader stays as it is', () => {
	const from = "// mine\nconst at = 'https://a.b'; /* two */\nconst text = `// not a shader`;\n";
	expect(leanShaders(from)).toBe(from);
});

test('a text put into a shader, and what follows it, is not taken for its end', () => {
	const from = `${G}a \${on ? \`// kept \${x}\` : '}'} b // gone\nc\`; // mine`;
	expect(leanShaders(from)).toBe(`${G}a \${on ? \`// kept \${x}\` : '}'} b \nc\`; // mine`);
});

test('division stays, and a comment ends with its shader', () => {
	expect(leanShaders(`${G}a / b / c // d\`; e // f`)).toBe(`${G}a / b / c \`; e // f`);
});

// Somebody may look for a comment to cut a shader there: without it another shader would come out.
test('every shader of the city says the same without comments', () => {
	const { stdout, stderr, exitCode } = Bun.spawnSync(
		['bun', '--no-env-file', new URL('./folk/lean.ts', import.meta.url).pathname],
		{ stdout: 'pipe', stderr: 'pipe' }
	);
	expect(`${exitCode} ${stderr.toString().slice(0, 2000)}`).toBe('0 ');
	const { texts, other } = JSON.parse(stdout.toString()) as { texts: number; other: string[] };
	expect(texts).toBeGreaterThan(250);
	expect(other).toEqual([]);
}, 60_000);
