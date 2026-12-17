import { z } from "astro/zod";
import * as s from "./content";
import {
  ZipReader,
  ZipWriter,
  BlobReader,
  BlobWriter,
  TextReader,
} from "@zip.js/zip.js";

const meta = z.strictObject({
  formatVersion: z.literal(1),
  id: s.slug.max(80),
  version: z.number().int().positive(),
  ...s.metadata.shape,
});
const lesson = s.lesson
  .extend({ id: s.slug, body: z.string().trim().min(1).max(150000) })
  .strict();
const schema = meta.extend({
  lessons: z.array(lesson).min(1).max(200),
  questions: s.questions.max(2000),
  flashcards: s.cards.max(2000),
  labs: s.labs.max(200),
  reference: s.reference.max(500),
  assets: z
    .array(
      z.strictObject({
        name: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}\.(csv|txt)$/),
        text: z.string().max(1000000),
      }),
    )
    .max(50)
    .default([]),
});
export type Pack = z.output<typeof schema>;
const sections = ["questions", "flashcards", "labs", "reference"] as const;
const limit = 8 * 1024 * 1024;
function fail(message: string): never {
  throw new Error(message);
}
export function validate(input: unknown): Pack {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    fail((issue.path.join(".") || "Pack") + " · " + issue.message);
  }
  const p = result.data;
  if (new Blob([JSON.stringify(p)]).size > limit) fail("Pack exceeds 8 MiB");
  s.unique(
    p.modules.map((m) => m.id),
    "modules",
  );
  s.unique(p.benchmarkLessons, "benchmarkLessons");
  s.unique(
    p.assets.map((a) => a.name),
    "assets",
  );
  s.unique(
    [...p.lessons, ...p.questions, ...p.flashcards, ...p.labs].map(
      (row) => row.id,
    ),
    "pack",
  );
  const modules = new Map(p.modules.map((m, i) => [m.id, i]));
  const ids = new Set(p.lessons.map((l) => l.id));
  for (const id of [
    ...p.benchmarkLessons,
    ...p.questions.map((q) => q.lessonId),
    ...p.flashcards.map((c) => c.lessonId),
    ...p.labs.map((l) => l.prerequisites),
  ]) {
    if (!ids.has(id)) fail("Unknown lesson · " + id);
  }
  for (const l of p.lessons) {
    if (!modules.has(l.moduleId)) fail("Unknown module · " + l.moduleId);
    const qs = p.questions.filter((q) => q.lessonId === l.id);
    if (
      !qs.some((q) => q.type === "scenario") ||
      !qs.some((q) => q.type !== "scenario") ||
      !p.flashcards.some((c) => c.lessonId === l.id)
    )
      fail(l.id + " needs an objective, scenario and flashcard");
  }
  p.lessons.sort(
    (a, b) =>
      modules.get(a.moduleId)! - modules.get(b.moduleId)! || a.order - b.order,
  );
  for (const m of p.modules) {
    const rows = p.lessons.filter((l) => l.moduleId === m.id);
    if (!rows.length || rows.some((l, i) => l.order !== i + 1))
      fail(m.id + " needs consecutive lessons starting at 1");
  }
  return p;
}
function json(text: string, name: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    fail("Invalid JSON in " + name);
  }
}
export async function decode(file: Blob): Promise<Pack> {
  if (!file.size || file.size > limit)
    fail("Select a nonempty file up to 8 MiB");
  if ((await file.slice(0, 2).text()) !== "PK")
    return validate(json(await file.text(), "curriculum"));
  const archive = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  const files = new Map<string, string>();
  let remaining = limit,
    count = 0;
  try {
    for await (const entry of archive.getEntriesGenerator()) {
      const path = entry.filename;
      if (++count > 260) fail("Too many archive entries");
      if (entry.directory && ["assets/", "lessons/"].includes(path)) continue;
      if (
        entry.directory ||
        entry.encrypted ||
        files.has(path) ||
        !/^((manifest|questions|flashcards|labs|reference)\.json|lessons\/[a-z0-9-]+\.md|assets\/[a-z0-9_-]+\.(txt|csv))$/.test(
          path,
        )
      )
        fail("Unexpected or duplicate file · " + path.slice(0, 120));
      if (entry.uncompressedSize > remaining)
        fail("Expanded archive exceeds 8 MiB");
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let text = "";
      await entry.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            remaining -= chunk.length;
            if (remaining < 0) fail("Expanded archive exceeds 8 MiB");
            text += decoder.decode(chunk, { stream: true });
          },
        }),
        { checkSignature: true },
      );
      files.set(path, text + decoder.decode());
    }
  } finally {
    await archive.close();
  }
  function take(path: string) {
    const value = files.get(path);
    if (value === undefined) fail("Missing " + path);
    files.delete(path);
    return value;
  }
  const info = meta
    .extend({
      lessons: z
        .array(lesson.omit({ body: true }))
        .min(1)
        .max(200),
    })
    .parse(json(take("manifest.json"), "manifest.json"));
  const lessons = info.lessons.map((l) => ({
    ...l,
    body: take("lessons/" + l.id + ".md"),
  }));
  const data = Object.fromEntries(
    sections.map((k) => [k, json(take(k + ".json"), k + ".json")]),
  );
  const assets = Array.from(files, ([path, text]) => {
    if (!path.startsWith("assets/")) fail("Unlisted lesson " + path);
    return { name: path.slice(7), text };
  });
  return validate({ ...info, ...data, lessons, assets });
}
export async function encode(input: Pack) {
  const p = validate(input);
  const writer = new ZipWriter(new BlobWriter("application/zip"), {
    useWebWorkers: false,
    level: 0,
  });
  const add = (path: string, text: string) =>
    writer.add(path, new TextReader(text));
  const manifest = meta.parse(
    Object.fromEntries(
      Object.keys(meta.shape).map((k) => [k, p[k as keyof Pack]]),
    ),
  );
  await add(
    "manifest.json",
    JSON.stringify({
      ...manifest,
      lessons: p.lessons.map(({ body, ...rest }) => rest),
    }),
  );
  for (const key of sections) await add(key + ".json", JSON.stringify(p[key]));
  for (const l of p.lessons) await add("lessons/" + l.id + ".md", l.body);
  for (const asset of p.assets) await add("assets/" + asset.name, asset.text);
  const blob = await writer.close();
  if (blob.size > limit)
    fail("Export exceeds 8 MiB. Reduce the curriculum size.");
  return blob;
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
