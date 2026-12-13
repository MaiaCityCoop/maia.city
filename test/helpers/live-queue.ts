import { beforeAll } from 'bun:test';
import { useLocal } from './local';

// Run the real Live lease, dispatch assignment and verification transactions.
// Only the external Git and OIDC evidence are synthetic here.
export function queueFixture(tag: string, env: Record<string, string> = {}) {
	const local = useLocal(tag, { env });
	const { sql, run } = local;
	const base = 'a'.repeat(40),
		key = 'b'.repeat(64),
		manifest = 'c'.repeat(64);
	beforeAll(async () => {
		await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [key]);
		await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [base, key]);
	});
	async function add(n: number, needs: string[] = [], existing?: string) {
		const intent = existing ?? (await run('intent.create', { title: 'Change ' + n })).id;
		const head = n.toString(16).padStart(40, '0');
		const [{ id }] = await sql('select delivery.admit($1,$2,$3,$4)::text as id', [
			intent,
			head,
			key,
			needs
		]);
		return { intent, id, head };
	}
	const take = async () =>
		(await sql('select id::text,members::text[] from delivery.take() where id is not null'))[0];
	const states = async () =>
		(await sql('select state from delivery.change order by id')).map((c) => c.state);
	const stream = async () => (await sql('select verified,active::text from delivery.stream'))[0];
	async function prepare(id: string, bad: string[] = []) {
		const tip = id.padStart(40, '1');
		await sql("select delivery.compose($1,$2,$3,$4,'{}')", [id, bad, tip, manifest]);
		await sql('update delivery.snapshot set requested_at=now(),runner_sha=$2 where id=$1', [
			id,
			base
		]);
		await sql('select delivery.assign($1,$2)', [id, id]);
		return {
			tip,
			finish: (
				ok: boolean,
				sha = tip,
				m = manifest,
				results: Record<string, boolean> = { [key]: ok }
			) =>
				sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
					id,
					sha,
					m,
					key,
					key,
					JSON.stringify(results),
					JSON.stringify([{ key, value: Number(ok) }])
				])
		};
	}
	const expire = (id: string) =>
		sql("update delivery.snapshot set deadline=now()-interval '1 second' where id=$1", [id]);
	return { ...local, base, key, add, take, prepare, expire, states, stream };
}
