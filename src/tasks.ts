export type Task = { id: number; text: string; done: boolean };

const KEY = "tasks";

export const readTasks = (): Task[] => {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(a)) return [];
    return a.filter(
      (t) =>
        t &&
        Number.isFinite(t.id) &&
        typeof t.text === "string" &&
        typeof t.done === "boolean",
    );
  } catch {
    return [];
  }
};
export const saveTasks = (l: Task[]) =>
  localStorage.setItem(KEY, JSON.stringify(l));

/** Nagging is on unless you switched it off. */
export const readNag = () => localStorage.getItem("taskNag") !== "0";
