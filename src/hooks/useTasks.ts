import { useEffect, useRef, useState } from "react";
import { readNag, readTasks, saveTasks } from "../tasks";
import type { Task } from "../tasks";

/** The to-do list, saved on this computer and synced between the pet window and the control panel. */
export function useTasks() {
  const [list, setList] = useState<Task[]>(readTasks);
  const [nag, setNagState] = useState(readNag);
  useEffect(() => {
    const h = (e: StorageEvent) => {
      if (e.key === "tasks") setList(readTasks());
      if (e.key === "taskNag") setNagState(e.newValue !== "0");
    };
    window.addEventListener("storage", h);
    return () => window.removeEventListener("storage", h);
  }, []);

  const commit = (l: Task[]) => {
    setList(l);
    saveTasks(l);
  };
  const add = (text: string) =>
    commit([...readTasks(), { id: Date.now(), text, done: false }]);
  /** Returns how many tasks are still open afterwards, or null if the task was un-ticked. */
  const toggle = (id: number): number | null => {
    const next = readTasks().map((t) =>
      t.id === id ? { ...t, done: !t.done } : t,
    );
    commit(next);
    const t = next.find((x) => x.id === id);
    return t?.done ? next.filter((x) => !x.done).length : null;
  };
  const remove = (id: number) => commit(readTasks().filter((t) => t.id !== id));
  const clearDone = () => commit(readTasks().filter((t) => !t.done));
  const toggleNag = () => {
    const n = !nag;
    setNagState(n);
    localStorage.setItem("taskNag", n ? "1" : "0");
  };

  return { list, add, toggle, remove, clearDone, nag, toggleNag };
}

const NAG_LINES = [
  "Still on your list:",
  "Psst. Don't forget:",
  "Not to nag, but:",
  "Remember this one?",
];
export const nagLine = (text: string) =>
  `${NAG_LINES[Math.floor(Math.random() * NAG_LINES.length)]} ${text}`;

/** Pet window only: every 20-40 minutes, if nagging is on and something is still open, calls onNag with a random open task. */
export function useTaskNag(onNag: (t: Task) => void) {
  const cb = useRef(onNag);
  cb.current = onNag;
  useEffect(() => {
    let timer: number;
    const loop = () => {
      timer = window.setTimeout(
        () => {
          if (readNag()) {
            const open = readTasks().filter((t) => !t.done);
            if (open.length)
              cb.current(open[Math.floor(Math.random() * open.length)]);
          }
          loop();
        },
        (20 + Math.random() * 20) * 60000,
      );
    };
    loop();
    return () => window.clearTimeout(timer);
  }, []);
}
