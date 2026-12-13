import { expect, test } from 'bun:test';
import { expectOnlyVerifiers } from './helpers/forge-effects';
import { recordingForge, scorePr } from './helpers/fixtures';
import { useLocal } from './helpers/local';
const { sql } = useLocal('forge-effects');
test('the effect assertion catches refused PR attempts, unexpected dispatches and retired checks', async () => {
	const pr = recordingForge();
	await expect(pr.forge.openPr(scorePr('unexpected'))).rejects.toThrow('Unexpected Forge call');
	expect(pr.posted).toEqual([]);
	await expect(expectOnlyVerifiers(sql, pr)).rejects.toThrow();
	const extra = recordingForge();
	await extra.forge.dispatch({
		snapshot: '1',
		candidate: 'a'.repeat(40),
		manifest: 'b'.repeat(64)
	});
	await expect(expectOnlyVerifiers(sql, extra)).rejects.toThrow();
	const quiet = recordingForge();
	await expectOnlyVerifiers(sql, quiet);
	await sql(
		`insert into forge_outbox(key,kind,adapter,body) values('check:legacy','check','github','{"kind":"check"}')`
	);
	await expect(expectOnlyVerifiers(sql, quiet)).rejects.toThrow();
});
