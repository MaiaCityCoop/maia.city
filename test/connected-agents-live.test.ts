// I-449: Disconnect on the app as live runs it: api/auth.ts offers the agents endpoints, and
// api/identity.ts refuses a token that is still valid and signed once its approval is gone.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';

test('an agent reaches the MCP with a signed token until Disconnect, and not after', () => {
	const r = spawnSync('bun', ['--no-env-file', 'test/agent-live-app.ts'], {
		encoding: 'utf8',
		env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
		timeout: 60_000
	});
	const line = r.stdout.split('\n').find((l) => l.startsWith('RESULT '));
	if (!line) throw new Error(`the app did not answer: ${r.stdout}${r.stderr}`);
	expect(JSON.parse(line.slice('RESULT '.length))).toEqual({
		before: { mcp: 200 },
		listed: [['Claude Code', 'live']],
		after: { disconnect: 200, mcp: 401, renewal: 400, code: 400, listed: [] }
	});
});
