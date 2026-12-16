// The app now runs on its own backend (Cloudflare). Pages keep importing `base44` from here,
// so nothing else had to change; see ./evClient.js.
export { base44 } from "./evClient";
