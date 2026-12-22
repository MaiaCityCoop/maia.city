// Postmark's webhooks. Outbound events (delivery, bounce, spam, open, click, subscription
// change) arrive at /webhooks/postmark, inbound mail at /webhooks/postmark/inbound. Both go
// through the one inbound door (api/inbound.ts): the HTTP basic auth whose password the sync
// derives from this environment's server token, then each body applies once (Postmark signs no key
// of its own). Without a token, or with the wrong password, every call is refused. The ops
// webhook.postmark and webhook.postmark_inbound apply them, run as Postmark's declared principal;
// a body that is not Postmark's shape is refused (400) before anything is stored.
import { Hono } from 'hono';
import { webhook } from './webhook';

export const postmarkWebhook = new Hono();

postmarkWebhook.post(
	'/',
	webhook({ provider: 'postmark', op: 'webhook.postmark', refused: 'unauthorized' })
);

postmarkWebhook.post(
	'/inbound',
	webhook({ provider: 'postmark', op: 'webhook.postmark_inbound', refused: 'unauthorized' })
);
