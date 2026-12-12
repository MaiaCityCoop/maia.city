import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const { ctx, actors } = useLocal('independent-ports');

test('concurrent operations keep the clients of their own context across async boundaries', async () => {
	const { runOp } = await import('../api/ops');
	const { createPorts } = await import('../api/adapters');
	const a = createPorts(),
		b = createPorts();
	expect(a.publisher).toBe(a.publisher);
	expect(a.publisher).not.toBe(b.publisher);
	const now = Date.now();
	const measure = async (seconds: number) => {
		const forge = recordingForge({
			runTimes: async () => {
				await Promise.resolve();
				return [{ id: 1, started: now - 120000, ended: now - 60000, queued: [seconds * 1000] }];
			}
		}).forge;
		const ports = createPorts({ forge });
		const result = await runOp(
			'harness.metrics',
			{ from: new Date(now - 3600000).toISOString(), to: new Date(now).toISOString() },
			actors.admin,
			undefined,
			{ ...ctx, ports }
		);
		expect(result).toMatchObject({ runner_queue: { jobs: 1, p80_seconds: seconds } });
	};
	await Promise.all([measure(2), measure(17)]);
});
