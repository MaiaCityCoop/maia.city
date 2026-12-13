import type { DbContext } from './registry';

// Live records admission, completion and observation separately. Absence of
// an initialized stream is different from an idle window on an active one.
type Counts = Record<
	'admitted' | 'verified' | 'observed' | 'releases' | 'conflicts' | 'failed' | 'expired',
	number
>;

export async function deliveryRates(ctx: DbContext, window: string[]) {
	const [row] = await ctx.db.query<Counts>(
		'SELECT admitted,verified,observed,releases,conflicts,failed,expired FROM delivery.rates($1,$2)',
		window
	);
	if (!row) return null;
	const ms = Date.parse(window[1]) - Date.parse(window[0]);
	const hourly = (count: number) => (ms > 0 ? (count * 3_600_000) / ms : null);
	return {
		...row,
		verified_per_hour: hourly(row.verified),
		observed_per_hour: hourly(row.observed)
	};
}
