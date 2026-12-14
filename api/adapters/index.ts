// The one place that picks implementations. Nothing else checks the environment.
import { getAiGateway } from '../ai';
import { getAsrGateway } from '../asr';
import { getPolar } from '../billing';
import { getTranscriber, guardedGet } from '../extract';
import { getForge } from '../forge';
import { getEmbedder } from '../ops/brain-recall';
import { getPublisher } from '../zernio';

import { config } from '../config';
import { neonAdapters } from './neon';
import type { Adapters } from './types';
import { requiredCredential } from '../services';
import { assertDeployed } from './boot';
import { doorKey } from '../door';

export type Runtime = Adapters & { ports: Ports };
let current: Runtime | undefined;

/** api/dev.ts installs the PGlite adapters before the app loads. */
export function setAdapters(adapters: Adapters | Runtime) {
	current = 'ports' in adapters ? adapters : { ...adapters, ports: createPorts() };
}

export function getAdapters(): Runtime {
	if (!current) {
		// Deployed on Neon (live, next): the function, a migration or a reset. I-382: never on a guess.
		assertDeployed();
		setAdapters(
			neonAdapters(requiredCredential('database'), config.bucket, requiredCredential('realtime'))
		);
	}
	return current!;
}

/** I-461: what this version checks the front door's proofs with; the secret stays in here. */
export const ownDoorKey = () => doorKey(requiredCredential('realtime'), config.env);

/** I-374: local runs (api/local.ts) install these; the deployed API never calls them. */
export { pgliteAdapters } from './pglite';
export type { Adapters, Database, FileStore, LiveHandle, LiveQueries, LiveQuery } from './types';
export { assertDeployed } from './boot';

const factories = {
	forge: getForge,
	ai: getAiGateway,
	asr: getAsrGateway,
	polar: getPolar,
	embedder: getEmbedder,
	transcriber: getTranscriber,
	publisher: getPublisher,
	get: () => guardedGet
};
export type Ports = { readonly [K in keyof typeof factories]: ReturnType<(typeof factories)[K]> };
// Each adapter set owns its lazily initialized clients, including the installation token cache.
export function createPorts(overrides: Partial<Ports> = {}): Ports {
	const clients = {} as Ports;
	for (const [name, make] of Object.entries(factories)) {
		Object.defineProperty(clients, name, {
			configurable: true,
			get() {
				const value = Object.hasOwn(overrides, name) ? overrides[name as keyof Ports] : make();
				Object.defineProperty(clients, name, { configurable: true, value });
				return value;
			}
		});
	}
	return clients;
}
