// Cloudflare Pages sends every /api/* request here.
import { handle } from '../../server/router.js';

export async function onRequest(context) {
  return handle(context.request, context.env, context);
}
