// G-14 (I-9) Live says which commit it runs, so "live" can wait for the code to serve.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
useLocal('gate-health-commit', {
	env: { MAIA_COMMIT: '0123456789abcdef0123456789abcdef01234567' }
});

test('/health reports the deployed commit', async () => {
	const { app } = await import('../api/index');
	const res = await app.request('/health');
	expect((await res.json()).commit).toBe('0123456789abcdef0123456789abcdef01234567');
});
