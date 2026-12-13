import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, base, key, add, take, prepare, states, stream } = queueFixture('q-red-main');
test('A red or incomplete proof cannot advance or stage', async () => {
	await add(1);
	const job = await take();
	const proof = await prepare(job.id);
	await expect(proof.finish(true, base)).rejects.toThrow();
	await expect(proof.finish(true, proof.tip, key)).rejects.toThrow();
	await expect(proof.finish(true, proof.tip, undefined, {})).rejects.toThrow();
	await expect(
		proof.finish(true, proof.tip, undefined, { [key]: true, extra: true })
	).rejects.toThrow();
	expect(await states()).toEqual(['checking']);
	await proof.finish(false);
	expect(await stream()).toEqual({ verified: base, active: null });
	expect(await states()).toEqual(['failed']);
	await expect(sql('select delivery.stage($1,$2,$2)', [job.id, key])).rejects.toThrow();
	expect(await sql('select snapshot from delivery.release')).toEqual([]);
});
