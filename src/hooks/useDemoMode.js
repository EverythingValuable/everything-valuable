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

let controlsVisible = false;
const controlsListeners = new Set();

export function setDemoControlsVisible(next) {
  controlsVisible = !!next;
  controlsListeners.forEach((fn) => fn(controlsVisible));
}

// The demo panel stays hidden by default so the page looks completely real on screen.
export function useDemoControlsVisible() {
  const [visible, setVisible] = useState(controlsVisible);

  useEffect(() => {
    controlsListeners.add(setVisible);
    setVisible(controlsVisible);
    return () => controlsListeners.delete(setVisible);
  }, []);

  return [visible, setDemoControlsVisible];
}

export function setDemoMode(next) {
  enabled = !!next;
  window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  listeners.forEach((fn) => fn(enabled));
  if (!enabled) setDemoControlsVisible(false);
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