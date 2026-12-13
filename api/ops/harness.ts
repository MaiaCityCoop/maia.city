import * as z from 'zod';
import { defineOp, OpError } from './registry';
import { deliveryRates } from './delivery-rates';
import { qualityOf } from './quality';
import { targetsOf } from './targets';
import { DAY, throughput } from './throughput';

export const harnessOps = [
	defineOp({
		name: 'harness.metrics',
		kind: 'query',
		description:
			'Live delivery over a half-open ISO time window, defaulting to seven days. Reports admissions, verified and observed members, delays, verifier cost, prior-window quality, lost claims, runner waits and ceilings. Unknown measurements are null.',
		input: z.object({ from: z.iso.datetime().optional(), to: z.iso.datetime().optional() }),
		run: async (ctx, { from, to }) => {
			const end = to ? Date.parse(to) : Date.now();
			const start = from ? Date.parse(from) : end - 7 * DAY;
			const prior = new Date(start - (end - start));
			if (!(start < end) || !Number.isFinite(prior.getTime())) throw new OpError(400, 'bad_window');
			const window = [new Date(start).toISOString(), new Date(end).toISOString()];
			const [more, delivery] = await Promise.all([
				throughput(ctx, { start, end }, window),
				deliveryRates(ctx, window)
			]);
			const quality = await qualityOf(ctx, window, [prior.toISOString(), window[0]], delivery);
			return {
				from: window[0],
				to: window[1],
				delivery,
				...more,
				expired_claims: quality.expired_claims,
				quality,
				targets: targetsOf({ ...more, quality, delivery })
			};
		}
	})
];
