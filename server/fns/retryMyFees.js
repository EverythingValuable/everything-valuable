// A buyer saved a new card: try any declined service fees of theirs again (within their 48 hours)
import { createClientFromRequest } from '../shim.js';
import { retryFees } from '../fees.js';

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
    return Response.json(await retryFees(base44, user.email));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
