// Built files (/assets/*) are only ever the real file or a 404.
// Without this, Pages answers a missing file (say, mid-deploy) with the site's HTML page and a 200,
// a browser keeps that wrong answer for the code file, and the site stays blank until the cache clears.
export async function onRequest(context) {
  const res = await context.next();
  const type = res.headers.get('content-type') || '';
  if (res.status === 200 && type.includes('text/html')) {
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  }
  return res;
}
