// I-133: the one way to Polar. The official client on the server POLAR_SERVER names, only where a
// key is set; everywhere else there is none, and billing answers billing_unavailable. Tests
// install a fake with the methods they need. I-398: the client sends every request through egress('polar'),
// so Polar is held to its declared hosts, timeout and stats like every other service.
import { createPolar, createPolarCore, type Polar } from '@polar-sh/sdk/2026-10';
import { config, type PolarServer } from '../config';
import { credential, egress } from '../services';

type Send = (
	request: [string, RequestInit],
	options?: { signal?: AbortSignal }
) => Promise<Response>;

/**
 * The SDK's client sends with the global fetch and takes no other (sendRequest, read in
 * @polar-sh/sdk 2026-10): every service method goes through its prototype's sendRequest, so that one
 * method is carried by egress instead. Its own timeout is left to egress's.
 */
function throughEgress() {
	const proto = Object.getPrototypeOf(createPolarCore({ accessToken: '' })) as {
		sendRequest: Send;
	};
	proto.sendRequest = ([url, init], options) =>
		egress('polar', url, {
			...init,
			signal:
				options?.signal && init.signal
					? AbortSignal.any([options.signal, init.signal])
					: (options?.signal ?? init.signal ?? undefined)
		});
}

export function getPolar(): Polar | null {
	const accessToken = credential('polar');
	const { environment } = config.polar;
	if (!accessToken) return null;
	if (!environment) throw new Error('POLAR_SERVER is not set');
	throughEgress();
	return createPolar({ accessToken, environment });
}

/** Why a deployed process may not use its Polar key; empty when it may, or has none. */
export function polarProblems(server: PolarServer): string[] {
	if (!credential('polar')) return [];
	const problems: string[] = [];
	if (config.polar.environment !== server)
		problems.push(`POLAR_SERVER is not ${server}, and this environment's Polar key needs it`);
	if (!config.polar.organizationId)
		problems.push('POLAR_ORGANIZATION_ID is not set, and Polar needs it');
	return problems;
}
