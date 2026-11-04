import { useEffect, useState } from "react";

const STORAGE_KEY = "ev-demo-mode";
const listeners = new Set();

function readInitial() {
  if (typeof window === "undefined") return false;
  const param = new URLSearchParams(window.location.search).get("demo");
  if (param === "1") return true;
  if (param === "0") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

let enabled = readInitial();

export function setDemoMode(next) {
  enabled = !!next;
  window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  listeners.forEach((fn) => fn(enabled));
}

export function useDemoMode() {
  const [on, setOn] = useState(enabled);

  useEffect(() => {
    listeners.add(setOn);
    setOn(enabled);
    return () => listeners.delete(setOn);
  }, []);

  const toggle = (value) => setDemoMode(typeof value === "function" ? value(enabled) : value);

  return [on, toggle];
}