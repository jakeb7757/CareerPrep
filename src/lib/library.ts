import { validate, type Pack } from "./pack";
import { parse } from "./study";
export function catalog(p: Pack) {
  return {
    track: "pack." + p.id,
    lessons: p.lessons.map((l) => l.id),
    labs: p.labs.map((l) => l.id),
    cards: p.flashcards.map((c) => c.id),
    objective: p.questions
      .filter((q) => q.type !== "scenario")
      .map((q) => q.id),
    scenario: p.questions.filter((q) => q.type === "scenario").map((q) => q.id),
  };
}
// Resolve writes only after transaction commit. A stale preview may not replace a newer version.
export function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, finish: (result: T) => void) => void,
) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("careerprep-library", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("packs", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("packs", mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(tx.error ?? Error("Library changed. Reload and try again."));
      action(tx.objectStore("packs"), (value) => (result = value));
      db.close();
    };
  });
}
export const list = () =>
  transaction<Pack[]>("readonly", (s, done) => {
    const req = s.getAll();
    req.onsuccess = () => done(req.result);
  });
export async function get(id: string) {
  const item = await transaction<Pack | undefined>("readonly", (s, done) => {
    const req = s.get(id);
    req.onsuccess = () => done(req.result);
  });
  if (!item)
    throw Error(
      "This pack is unavailable in this browser. Import it from the library.",
    );
  return validate(item);
}
export function change(p: Pack, expected?: number, remove = false) {
  if (!remove) {
    const c = catalog(p);
    const saved = localStorage.getItem("careerprep." + c.track + ".v1");
    if (saved !== null)
      try {
        parse(saved, c);
      } catch {
        throw Error(
          "Existing progress is incompatible. Use a different pack ID or restore the prior version.",
        );
      }
  }
  return transaction<void>("readwrite", (s, done) => {
    const req = s.get(p.id);
    req.onsuccess = () => {
      if (req.result?.version !== expected) {
        s.transaction.abort();
        return;
      }
      if (remove) s.delete(p.id);
      else s.put(p);
      done();
    };
  });
}
