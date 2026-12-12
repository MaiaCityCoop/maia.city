import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pagesAccess } from '../delivery/deploy-host';

const next = { NEXT_PAGES_DEPLOY_KEY: 'synthetic-next-key' };
const live = { MAIA_PAGES_TOKEN: 'synthetic-live-token' };

test('a Pages credential cannot stand in for the other target', async () => {
	expect(() => pagesAccess(live, 'next')).toThrow('NEXT_PAGES_DEPLOY_KEY');
	expect(() => pagesAccess(next, 'live')).toThrow('MAIA_PAGES_TOKEN');
	await pagesAccess({ ...live, ...next }, 'live')(tmpdir(), async (url, vars) => {
		expect(url).toBe('https://github.com/MaiaCityCoop/maia.city.git');
		expect(vars).toEqual({
			GIT_CONFIG_COUNT: '1',
			GIT_CONFIG_KEY_0: `http.${url}.extraheader`,
			GIT_CONFIG_VALUE_0:
				'Authorization: Basic ' +
				Buffer.from('x-access-token:synthetic-live-token').toString('base64')
		});
	});
});

test('Next pins GitHub Ed25519 and removes its exclusive deployment key on transport failure', async () => {
	let dir = '';
	await expect(
		pagesAccess({ ...live, ...next }, 'next')(tmpdir(), async (url, vars) => {
			expect(url).toBe('git@github.com:MaiaCityCoop/next.maia.city.git');
			expect(vars.GIT_CONFIG_VALUE_0).toBeUndefined();
			expect(JSON.stringify(vars)).not.toContain(next.NEXT_PAGES_DEPLOY_KEY);
			dir = vars.MAIA_SSH_DIR;
			expect(statSync(dir).mode & 0o777).toBe(0o700);
			const key = join(dir, 'identity');
			expect(statSync(key).mode & 0o777).toBe(0o600);
			expect(readFileSync(key, 'utf8')).toBe('synthetic-next-key\n');
			const [host, type, pin] = readFileSync(join(dir, 'hosts'), 'utf8').trim().split(' ');
			expect([host, type]).toEqual(['github.com', 'ssh-ed25519']);
			expect(createHash('sha256').update(Buffer.from(pin, 'base64')).digest('base64')).toBe(
				'+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU='
			);
			for (const flag of [
				'-F /dev/null',
				'BatchMode=yes',
				'StrictHostKeyChecking=yes',
				'GlobalKnownHostsFile=/dev/null',
				'HostKeyAlgorithms=ssh-ed25519',
				'UserKnownHostsFile="$MAIA_SSH_DIR/hosts"',
				'IdentityAgent=none',
				'IdentitiesOnly=yes',
				'-i "$MAIA_SSH_DIR/identity"'
			])
				expect(vars.GIT_SSH_COMMAND).toContain(flag);
			throw Error('offline failure');
		})
	).rejects.toThrow('offline failure');
	expect(existsSync(dir)).toBe(false);
});
