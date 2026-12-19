// ev-clock: a Cloudflare Worker that keeps Everything Valuable's sale clock running when nobody is on the site.
// Once a minute it calls the site's /api/tick, which ends previews, starts and settles the PRI$OMETER, cancels
// unpaid sales and sends reminders and price alerts. It holds no data and no secrets.
//
// Set up in the Cloudflare dashboard: Workers & Pages > Create > Worker named "ev-clock", paste this file,
// then Settings > Trigger events > Cron triggers > every 1 minute.
// Cloudflare Access must let /api/tick through on both everythingvaluable.com and everything-valuable.pages.dev
// (the "EV clock" Access application, a Bypass policy for that one path).
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(fetch("https://everythingvaluable.com/api/tick", { method: "POST" }).then((r) => r.text()).catch(() => {}));
  },
  // Opening the Worker's address shows what the site answered, to check the connection by hand
  async fetch() {
    const r = await fetch("https://everythingvaluable.com/api/tick", { method: "POST", redirect: "manual" });
    return new Response("site answered " + r.status + (r.status === 200 ? ": " + (await r.text()) : " to " + String(r.headers.get("location")).split("?")[0]));
  },
};
