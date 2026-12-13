import { useEffect, useState } from "react";

export const SLEEP_OPTIONS: [number, string][] = [
  [3, "3 min"],
  [5, "5 min"],
  [10, "10 min"],
  [20, "20 min"],
];
const readMins = (v: string | null) => {
  const n = Number(v);
  return SLEEP_OPTIONS.some(([m]) => m === n) ? n : 5;
};

/** Plain reader, used by the pet window's watcher so it always sees the latest values. */
export const readSleep = () => ({
  on: localStorage.getItem("sleep") !== "0",
  mins: readMins(localStorage.getItem("sleepMins")),
});

/** Sleep mode settings (on by default, 5 minutes), synced between the pet window and the control panel. */
export function useSleepSettings() {
  const [on, setOn] = useState(() => readSleep().on);
  const [mins, setMinsState] = useState(() => readSleep().mins);
  useEffect(() => {
    const h = (e: StorageEvent) => {
      if (e.key === "sleep") setOn(e.newValue !== "0");
      if (e.key === "sleepMins") setMinsState(readMins(e.newValue));
    };
    window.addEventListener("storage", h);
    return () => window.removeEventListener("storage", h);
  }, []);
  const toggle = () => {
    const n = !on;
    setOn(n);
    localStorage.setItem("sleep", n ? "1" : "0");
  };
  const setMins = (m: number) => {
    setMinsState(m);
    localStorage.setItem("sleepMins", String(m));
  };
  return { on, toggle, mins, setMins };
}
