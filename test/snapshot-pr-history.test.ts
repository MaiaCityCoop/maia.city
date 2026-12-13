import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';
import { activate } from './helpers/verified-batch';

const { run, ctx, sql } = useLocal('snapshot-pr-history');

test('only the original intent may link a replaced PR, including late outbox receipts', async () => {
	const { linkRequestedPr } = await import('../api/ops/intent-pr');
	const { holderOf } = await import('../api/ops/intent-edit');
	await activate(sql);
	const create = () => run('intent.create', { title: 'PR ownership', state: 'working' });
	const { id: owner } = await create();
	const { id: intent } = await create();
	const branch = 'test/other-owner';
	await run('intent.update', { intent, branch });
	const { claim } = await run('intent.claim', { intent });
	await sql(
		`insert into delivery.change(intent,head,review,admitted_review_id,review_epoch,refreshed_review,pr_chain)
 values ($1,repeat('a',40),repeat('1',64),'original',2,repeat('2',64),array[31,32,33])`,
		[owner]
	);
	const refused = /PR belongs to another intent/;
	await expect(
		sql("insert into intent(id,title,pr_number) values(gen_random_uuid(),'Other',31)")
	).rejects.toThrow(refused);
	await expect(run('intent.update', { intent, pr_number: 32 })).rejects.toThrow(refused);
	const link = (pr: number) => linkRequestedPr(ctx, intent, branch, pr, holderOf(ctx), claim.token);
	await expect(link(31)).rejects.toThrow(refused);
	expect((await run('intent.get', { intent })).pr_number).toBeNull();
	await sql('update intent set pr_number=33 where id=$1', [owner]);
	expect(await link(34)).toBe(true);
});
