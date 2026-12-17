import { useEffect, useRef } from "react";
import { readSleep } from "./useSleepSettings";

type Opts = {
  isSleeping(): boolean;
  canSleep(): boolean; // the pet isn't busy, dragged, hovered or showing its menu
  onSleep(): void;
  onWake(): void;
};

/** Pet window only. Polls the OS idle time and puts the pet to sleep or wakes it. */
export function useSleepWatcher(o: Opts) {
  const ref = useRef(o);
  ref.current = o;
  useEffect(() => {
    let checking = false;
    const t = window.setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const idle = await window.api.idleTime();
        const { on, mins } = readSleep();
        const c = ref.current;
        if (c.isSleeping()) {
          if (!on || idle < 3) c.onWake(); // any input, or sleep mode switched off
        } else if (on && idle >= mins * 60 && c.canSleep()) {
          c.onSleep();
        }
      } catch {
        /* idle time unavailable: never sleep */
      } finally {
        checking = false;
      }
    }, 1500);
    return () => window.clearInterval(t);
  }, []);
}
