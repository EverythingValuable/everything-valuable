import { base44 } from "@/api/base44Client";

// Calls a backend function and returns its data, or throws an Error with the server's message.
export async function callFunction(name, args = {}) {
  try {
    const res = await base44.functions.invoke(name, args);
    const data = res?.data ?? res;
    if (data && data.error) throw Object.assign(new Error(data.error), { data });
    return data;
  } catch (err) {
    const data = err?.response?.data || err?.data || null;
    const msg = data?.error || err?.message || "Something went wrong. Please try again.";
    throw Object.assign(new Error(msg), { data });
  }
}
