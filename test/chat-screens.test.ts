// The screens in avenMAIA's chat are on next and not yet on live: there nobody may call their ops, and
// she is not told of them.
import { expect, test } from 'bun:test';

const SCRIPT = `
const { ops } = await import('./api/ops/index');
const { PROMPTS } = await import('./api/prompts');
console.log(JSON.stringify({
	faces: ops.filter((o) => o.name.startsWith('face.')).length,
	others: ops.length > 50,
	told: PROMPTS.maiaRole.text.includes('face.')
}));`;
async function on(env: string) {
	const { PATH = '' } = process.env;
	const child = Bun.spawn(['bun', '--no-env-file', '-e', SCRIPT], {
		env: { PATH, NEON_BRANCH: env, API_URL: 'https://api.example.org' },
		stderr: 'pipe'
	});
	const [out, err] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text()
	]);
	expect(await child.exited, err).toBe(0);
	return JSON.parse(out.trim().split('\n').at(-1)!);
}

test('the chat has screens on next, and none on live', async () => {
	const [next, live] = await Promise.all([on('next'), on('live')]);
	expect(next).toEqual({ faces: 6, others: true, told: true });
	expect(live).toEqual({ faces: 0, others: true, told: false });
});
