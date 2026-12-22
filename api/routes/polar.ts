// Polar's webhook. Verified through the one inbound door (api/inbound.ts): the
// Standard Webhooks signature over the raw body, with the secret billing.sync stored when it
// registered this endpoint (next only), within the one window; each webhook-id applies once.
// Without the secret every call is refused, and the reconcile still brings citizenship back.
// The op webhook.polar applies it, run as Polar's declared principal.
import { Hono } from 'hono';
import { webhook } from './webhook';

export const polarWebhook = new Hono();

polarWebhook.post('/', webhook({ provider: 'polar', op: 'webhook.polar' }));
