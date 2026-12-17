import type { MarkdownInstance } from "astro";
import * as schema from "./content";
import type { z } from "astro/zod";

const files = import.meta.glob("../content/tracks/*/*.json", {
  eager: true,
  import: "default",
});
const docs = import.meta.glob<MarkdownInstance<Record<string, unknown>>>(
  "../content/tracks/*/lessons/*.md",
  { eager: true },
);
export const tracks = [
  ...new Set(
    [...Object.keys(files), ...Object.keys(docs)].map(
      (path) => path.split("/")[3],
    ),
  ),
].sort();

function load(id: string) {
  const dir = "../content/tracks/" + schema.slug.parse(id) + "/";
  function read<S extends z.ZodType>(
    filename: string,
    validator: S,
    value: unknown = files[dir + filename],
  ): z.output<S> {
    const result = validator.safeParse(value);
    if (!result.success)
      throw Error(dir + filename + " · " + result.error.message);
    return result.data;
  }
  const meta = read("track.json", schema.metadata);
  const modules = meta.modules.map((m, i) => ({ ...m, order: i + 1 }));
  schema.unique(
    modules.map((m) => m.id),
    id + "/modules",
  );
  schema.unique(meta.benchmarkLessons, id + "/benchmarkLessons");
  const lessons = Object.entries(docs)
    .filter(([path]) => path.startsWith(dir))
    .map(([path, doc]) => {
      const key = schema.slug.parse(path.split("/").pop()!.slice(0, -3));
      const data = read(
        "lessons/" + key + ".md",
        schema.lesson,
        doc.frontmatter,
      );
      const module = modules.find((m) => m.id === data.moduleId);
      if (!module || !doc.rawContent().trim())
        throw Error(path + " · unknown module or empty lesson");
      return {
        id: key,
        data,
        Content: doc.Content,
        body: doc.rawContent(),
        order: module.order,
      };
    })
    .sort((a, b) => a.order - b.order || a.data.order - b.data.order);
  for (const m of modules) {
    const group = lessons.filter((l) => l.data.moduleId === m.id);
    if (!group.length || group.some((l, i) => l.data.order !== i + 1))
      throw Error(id + "/" + m.id + " · number lessons consecutively from 1");
  }
  function lookup(key: string) {
    const item = lessons.find((l) => l.id === key);
    if (!item) throw Error(id + " · unknown lesson " + key);
    return item;
  }
  const questions = read("questions.json", schema.questions).map((q) => ({
    id: q.id,
    data: { ...q, moduleId: lookup(q.lessonId).data.moduleId },
  }));
  const cards = read("flashcards.json", schema.cards).map((c) => ({
    id: c.id,
    data: { ...c, moduleId: lookup(c.lessonId).data.moduleId },
  }));
  const labs = read("labs.json", schema.labs).map((l) => ({
    id: l.id,
    data: { ...l, moduleId: lookup(l.prerequisites).data.moduleId },
  }));
  const reference = read("reference.json", schema.reference);
  schema.unique(
    [...lessons, ...questions, ...cards, ...labs].map((row) => row.id),
    id,
  );
  for (const l of lessons) {
    const qs = questions.filter((q) => q.data.lessonId === l.id);
    if (
      !qs.some((q) => q.data.type === "scenario") ||
      !qs.some((q) => q.data.type !== "scenario") ||
      !cards.some((c) => c.data.lessonId === l.id)
    )
      throw Error(
        id +
          "/" +
          l.id +
          " · expected an objective question, scenario and flashcard",
      );
  }
  meta.benchmarkLessons.forEach(lookup);
  const base = import.meta.env.BASE_URL + id;
  return {
    ...meta,
    id,
    base,
    modules,
    lessons,
    questions,
    cards,
    labs,
    reference,
    cases: meta.benchmarkLessons,
    url: (l: (typeof lessons)[number]) =>
      base + "/learn/" + l.data.moduleId + "/" + l.id + "/",
  };
}
export const courses = tracks.map(load);
export function course(path: string) {
  const found = courses.find((c) => path.startsWith(c.base + "/"));
  if (!found) throw Error("Unknown track " + path);
  return found;
}
export function trackPaths() {
  return tracks.map((track) => ({ params: { track } }));
}

export function courseCatalog({
  id,
  lessons,
  labs,
  cards,
  questions,
}: (typeof courses)[number]) {
  const rowId = (r: { id: string }) => r.id;
  return {
    track: id,
    lessons: lessons.map(rowId),
    labs: labs.map(rowId),
    cards: cards.map(rowId),
    objective: questions.filter((q) => q.data.type !== "scenario").map(rowId),
    scenario: questions.filter((q) => q.data.type === "scenario").map(rowId),
  };
}
