import { z } from "astro/zod";
import { catalog, list, transaction } from "./library";
import { validate, type Pack } from "./pack";
import { parse, type Catalog } from "./study";

const format = "careerprep-library";
const limit = 64 * 1024 * 1024;
const trackPattern = /^(?:pack\.)?[a-z0-9]+(?:-[a-z0-9]+)*$/;
const key = (track: string) => "careerprep." + track + ".v1";
const fileSchema = z.strictObject({
  format: z.literal(format),
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  packs: z.array(z.unknown()),
  progress: z.array(
    z.strictObject({
      track: z.string().regex(trackPattern),
      state: z.unknown(),
    }),
  ),
});
type Snapshot = { packs: Pack[]; progress: Map<string, string> };
export async function snapshot(): Promise<Snapshot> {
  const packs = await list();
  const progress = new Map<string, string>();
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (!name?.startsWith("careerprep.") || !name.endsWith(".v1")) continue;
    const track = name.slice("careerprep.".length, -3);
    if (trackPattern.test(track))
      progress.set(track, localStorage.getItem(name)!);
  }
  return { packs, progress };
}
function check(track: string, raw: string, tracks: Map<string, Catalog>) {
  try {
    return parse(raw, tracks.get(track) ?? { track, detached: true });
  } catch {
    throw Error("Invalid or incompatible study history for " + track + ".");
  }
}
function catalogs(builtins: Catalog[], packs: Pack[]) {
  return new Map(
    [...builtins, ...packs.map(catalog)].map((c) => [c.track!, c]),
  );
}
export function backup(data: Snapshot, builtins: Catalog[]) {
  const packs = data.packs.map(validate);
  const tracks = catalogs(builtins, packs);
  const progress = Array.from(data.progress, ([track, raw]) => ({
    track,
    state: check(track, raw, tracks),
  }));
  const file = new Blob(
    [
      JSON.stringify({
        format,
        version: 1,
        createdAt: new Date().toISOString(),
        packs,
        progress,
      }),
    ],
    { type: "application/json" },
  );
  if (file.size > limit)
    throw Error(
      "Library exceeds 64 MiB. Export individual packs and progress instead.",
    );
  return file;
}
export async function previewRestore(
  file: Blob,
  current: Snapshot,
  builtins: Catalog[],
) {
  if (!file.size || file.size > limit)
    throw Error("Choose a library backup up to 64 MiB.");
  const result = fileSchema.safeParse(JSON.parse(await file.text()));
  if (!result.success)
    throw Error("Choose a valid CareerPrep version 1 library backup.");
  const { createdAt, packs: items, progress: rows } = result.data;
  const packs = items.map(validate);
  const existing = new Map(current.packs.map((p) => [p.id, p]));
  const tracks = catalogs(builtins, [...current.packs, ...packs]);
  const progress = new Map<string, string>();
  const details: string[] = [];
  if (new Set(packs.map((p) => p.id)).size !== packs.length)
    throw Error("Duplicate curriculum ID.");
  for (const { track, state } of rows) {
    if (progress.has(track))
      throw Error("Duplicate progress for " + track + ".");
    const value = check(track, JSON.stringify(state), tracks);
    progress.set(track, JSON.stringify(value));
  }
  for (const p of packs) {
    const old = existing.get(p.id);
    const track = "pack." + p.id;
    const retained = current.progress.get(track);
    if (retained !== undefined && !progress.has(track))
      check(track, retained, tracks);
    details.push(
      (old ? "Replace v" + old.version + " with " : "Add ") +
        "v" +
        p.version +
        " · " +
        p.name +
        " (" +
        p.id +
        ")",
    );
  }
  for (const track of progress.keys()) {
    details.push(
      (current.progress.has(track) ? "Replace" : "Add") +
        " progress · " +
        track +
        (tracks.has(track) ? "" : " (saved until track is available)"),
    );
  }
  if (!details.length) throw Error("This backup is empty.");
  return { createdAt, details, packs, progress };
}

// The two stores do not share a transaction. Keep the previous values until
// IndexedDB commits and undo completed localStorage writes on any failure.
export async function restore(next: Snapshot, before: Snapshot) {
  const written: string[] = [];
  let problem: unknown;
  try {
    await transaction<void>("readwrite", (store, done) => {
      const request = store.getAll();
      request.onsuccess = () => {
        try {
          const changed =
            JSON.stringify(request.result) !== JSON.stringify(before.packs);
          if (changed)
            throw Error("Library changed. Preview the backup again.");
          const affected = new Set([
            ...next.progress.keys(),
            ...next.packs.map((p) => "pack." + p.id),
          ]);
          for (const track of affected) {
            if (
              localStorage.getItem(key(track)) !==
              (before.progress.get(track) ?? null)
            )
              throw Error("Progress changed. Preview the backup again.");
          }
          for (const p of next.packs) store.put(p);
          for (const [track, raw] of next.progress) {
            localStorage.setItem(key(track), raw);
            written.push(track);
          }
          done();
        } catch (e) {
          problem = e;
          store.transaction.abort();
        }
      };
    });
  } catch (e) {
    let failed = false;
    for (const track of written.reverse()) {
      try {
        const old = before.progress.get(track);
        if (old === undefined) localStorage.removeItem(key(track));
        else localStorage.setItem(key(track), old);
      } catch {
        failed = true;
      }
    }
    if (failed)
      throw Error(
        "Could not undo all progress changes. Check browser storage and restore your previous backup.",
      );
    throw problem ?? e;
  }
}
