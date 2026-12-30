// fal.ai: any of its models for voice, music, effects, pictures, video and 3D, behind one seam. The
// key goes only to fal's own hosts (api.fal.ai, queue.fal.run); a finished file's public link gets none.
import * as z from 'zod';
import { config } from './config';
import { credential, egress } from './services';

export type Price = { usd: number | null; confidence: string };
const ASKED = z.object({
	request_id: z.string(),
	status_url: z.url(),
	response_url: z.url()
});
export type Asked = z.output<typeof ASKED>;
const ESTIMATE = z.object({
	status: z.string(),
	confidence: z.string().optional(),
	cost_total: z.string().nullish()
});
const PAST = z.object({
	request_id: z.string(),
	endpoint_id: z.string(),
	sent_at: z.string(),
	ended_at: z.string().nullish(),
	status_code: z.number().nullish(),
	json_input: z.record(z.string(), z.unknown()).nullish(),
	json_output: z.unknown()
});
/** A request as fal remembers it. */
export type Past = z.output<typeof PAST>;
const HISTORY = z.object({ items: z.array(PAST), next_cursor: z.string().nullish() });
const MODELS = z.object({ models: z.array(z.record(z.string(), z.unknown())) });
const REFUSAL = z.object({ detail: z.unknown().optional(), error: z.unknown().optional() });
/** Fal answered, and said no: it did nothing and costs nothing. */
export class Refused extends Error {}

const words = (body: string) => {
	const json = z
		.string()
		.transform((s, c) => {
			try {
				return JSON.parse(s) as unknown;
			} catch {
				c.addIssue('no JSON');
				return z.NEVER;
			}
		})
		.pipe(REFUSAL)
		.safeParse(body);
	const why = json.data?.detail ?? json.data?.error ?? body;
	return typeof why === 'string' ? why : JSON.stringify(why);
};
const said = async (res: Response) => words(await res.text()).slice(0, 500);

function client(key: string) {
	const headers = { authorization: `Key ${key}`, 'content-type': 'application/json' };
	const get = (url: string) => egress('fal', url, { headers, redirect: 'error' });
	const post = (url: string, body: unknown) =>
		egress('fal', url, { method: 'POST', headers, body: JSON.stringify(body), redirect: 'error' });
	return {
		/** What one exact request would cost; no price if fal cannot tell all of it beforehand. */
		async price(model: string, input: object): Promise<Price> {
			const res = await post(
				`${config.fal.apiUrl}/models/pricing/estimate?expand=account_pricing`,
				{
					items: [{ endpoint_id: model, input }]
				}
			);
			if (!res.ok) throw new Refused(`fal ${res.status}: ${await said(res)}`);
			const all = ESTIMATE.parse(await res.json());
			const usd = all.status === 'complete' && all.cost_total ? Number(all.cost_total) : NaN;
			const known = Number.isFinite(usd) && usd >= 0;
			return { usd: known ? usd : null, confidence: (known && all.confidence) || 'unknown' };
		},
		async submit(model: string, input: object): Promise<Asked> {
			const res = await post(`${config.fal.queueUrl}/${model}`, input);
			if (res.ok) return ASKED.parse(await res.json());
			const why = `fal ${res.status}: ${await said(res)}`;
			throw res.status < 500 ? new Refused(why) : new Error(why);
		},
		/** What came out, or null while it is still being made. */
		async result(
			asked: Pick<Asked, 'status_url' | 'response_url'>
		): Promise<{ ok: boolean; output: unknown } | null> {
			const status = await get(asked.status_url);
			if (!status.ok) throw new Error(`fal ${status.status}: ${await said(status)}`);
			if (z.object({ status: z.string() }).parse(await status.json()).status !== 'COMPLETED')
				return null;
			const res = await get(asked.response_url);
			// Busy or down is not the run's own failure: ask again later.
			if (res.status === 429 || res.status === 401 || res.status === 403)
				throw new Error(`fal ${res.status}: ${await said(res)}`);
			return res.ok
				? { ok: true, output: await res.json() }
				: { ok: false, output: { error: `${res.status}: ${await said(res)}` } };
		},
		/** Requests fal remembers, newest first, with all that went in and came out. */
		async history(query: Record<string, string>) {
			const asked = new URLSearchParams({ ...query, expand: 'payloads' });
			const res = await get(`${config.fal.apiUrl}/models/requests/by-endpoint?${asked}`);
			if (!res.ok) throw new Refused(`fal ${res.status}: ${await said(res)}`);
			return HISTORY.parse(await res.json());
		},
		async models(query: Record<string, string>) {
			const res = await get(`${config.fal.apiUrl}/models?${new URLSearchParams(query)}`);
			if (!res.ok) throw new Refused(`fal ${res.status}: ${await said(res)}`);
			return MODELS.parse(await res.json()).models;
		}
	};
}
export type Fal = ReturnType<typeof client>;

/** None where no key is set. */
export function getFal(): Fal | null {
	const key = credential('fal');
	return key ? client(key) : null;
}
