// The delivery adapter (I-453): live starts its own next step as one run of delivery.yml. Its own
// adapter, so the fence on the retired GitHub writers stays as it is. The job it starts asks live
// for authorization again before it changes anything.
import type { DeliveryStep } from '../forge';
import { adapter } from './adapter';

export type DeliveryWrite = { kind: 'advance'; step: string; inputs: DeliveryStep };

export const delivery = adapter<DeliveryWrite>({
	budget: { perMinute: 5, perHour: 60 },
	reachable: (ctx) => !!ctx.ports.forge,
	kinds: {
		advance: {
			first: true,
			requiresCommit: true,
			keep: true,
			key: (w) => w.step,
			deliver: async (ctx, w, id) => (await import('../ops/advance')).startStep(ctx, w, id)
		}
	}
});
