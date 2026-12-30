// The fixed public addresses, free of runtime env so CI scripts can import them too.
// api/config.ts re-exports them.

/** The repository, declared once; api and scripts import it. */

/** live only. */
export const LIVE_ORIGIN = 'https://maia.city';
/** next at /, main at /main/, PR previews at /pr-N/. */
export const STAGING_ORIGIN = 'https://next.maia.city';

/** The live API: https://<live branch id>-api<function host suffix>. */
export const LIVE_API_URL =
	'https://br-silent-hall-bh3dqkli-api.compute.c-10.eu-central-1.aws.neon.tech';

export const LIVE_REALTIME_URL =
	'wss://ep-morning-cell-bhcq3rab.rt.c-10.eu-central-1.aws.neon.tech';

/** The next API; its MCP is one of the audiences live issues agent tokens for. */
export const NEXT_API_URL =
	'https://br-wild-fog-bhxug8xx-api.compute.c-10.eu-central-1.aws.neon.tech';

/** Where next keeps its files: live takes a finished film over from there (engine.unpack). */
export const NEXT_FILES_HOST = 'br-wild-fog-bhxug8xx.storage.c-10.eu-central-1.aws.neon.tech';

export const NEXT_REALTIME_URL =
	'wss://ep-raspy-forest-bhyc2zzt.rt.c-10.eu-central-1.aws.neon.tech';

/** Where Zernio sends its webhooks: the live API function, not the static site at maia.city. */
export const ZERNIO_WEBHOOK_URL = `${LIVE_API_URL}/webhooks/zernio`;
