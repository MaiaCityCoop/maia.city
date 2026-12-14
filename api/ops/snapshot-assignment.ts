// What a snapshot is asked to run, read the same way by Live and by the trusted jobs. No
// configuration may be needed here: the jobs that measure and observe have none.
import type { Reading } from '../gates';

/** Old versions Live asked for stand in the readings until the report replaces them. */
export const asked = (old: { key: string }[]): Reading[] =>
	old.map(({ key }) => ({ key, value: null }));

/** What a snapshot runs: its set, every other test of its tree and the old versions asked for. */
export const ASSIGNMENT = `j.policy,p.required::text[] as required,j.extra::text[] as extra,o.keys as informs,
 (select jsonb_agg(jsonb_build_object('key',d.key,'mount',d.mount,'path',d.location,'check',d.spec))
  from delivery.obligation d where d.key=any(p.required || j.extra || o.keys::delivery.digest[])) as definitions`;
export const ASSIGNED = `join delivery.policy p on p.digest=j.policy cross join lateral (
 select coalesce(array_agg(distinct item->>'key'),'{}') as keys
 from jsonb_array_elements(coalesce(j.readings,'[]'::jsonb)) item
 where not(item->>'key'=any(p.required::text[] || j.extra::text[]))) o`;
