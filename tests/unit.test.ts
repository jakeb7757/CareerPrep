import { test, expect } from "vitest";
import {
  grade,
  fresh,
  parse,
  assessment,
  mixed,
  due,
  stats,
} from "../src/lib/study";
import {
  questions,
  unique,
  metadata,
  cards,
  labs,
  reference,
} from "../src/lib/content";
import example from "../examples/coordinator/questions.json";
import track from "../examples/coordinator/track.json";
import deck from "../examples/coordinator/flashcards.json";
import exercises from "../examples/coordinator/labs.json";
import notes from "../examples/coordinator/reference.json";
test("the optional sample uses the public schemas", () => {
  metadata.parse(track);
  questions.parse(example);
  cards.parse(deck);
  labs.parse(exercises);
  reference.parse(notes);
});
test("invalid keys and duplicate IDs fail", () => {
  expect(() =>
    questions.parse([{ ...example[0], correctOptionIds: ["missing"] }]),
  ).toThrow();
  expect(() => unique(["a", "a"], "track")).toThrow();
});
test("multiple choice uses exact sets", () => {
  expect(grade(["a", "b"], ["b", "a"])).toBe(true);
  expect(grade(["a", "b"], ["b"])).toBe(false);
});
test("progress replacement requires matching track and valid data", () => {
  const c = {
    track: "a",
    lessons: [],
    labs: [],
    objective: [],
    scenario: [],
    cards: [],
  };
  const raw = JSON.stringify({ ...fresh(), track: "a" });
  expect(parse(raw, c, true)).toEqual(fresh());
  expect(() => parse(raw, { ...c, track: "b" }, true)).toThrow();
  expect(() => parse("{}", c)).toThrow();
});
test("a fresh set needs thirty distinct first attempts", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    mode: "assessment" as const,
    questionId: String(i),
    result: i < 24,
    timestamp: i,
  }));
  expect(assessment([...rows.slice(1), rows[1]]).passed).toBe(false);
  expect(assessment(rows).passed).toBe(true);
  expect(stats([...rows, rows[0]]).repeat).toHaveLength(1);
  expect(
    mixed([{ moduleId: "x" }, { moduleId: "x" }, { moduleId: "y" }], 2)
      .map((x) => x.moduleId)
      .sort(),
  ).toEqual(["x", "y"]);
  expect(due("Again", 0)).toBe(600000);
});
import { validate, encode, decode } from "../src/lib/pack";
import { ZipWriter, BlobWriter, TextReader } from "@zip.js/zip.js";
const pack = {
  ...track,
  formatVersion: 1,
  version: 1,
  id: "planner",
  questions: example,
  flashcards: deck,
  labs: exercises,
  reference: notes,
  lessons: [
    {
      id: "ownership",
      title: "Explain",
      body: "## Interview",
      moduleId: "communication",
      order: 1,
      estimatedMinutes: 2,
      objectives: ["Show contribution"],
      sources: [
        { title: "Guide", verified: "2026-12-16", href: "https://example.org" },
      ],
    },
  ],
  assets: [{ name: "counts.csv", text: "team,n\nA,1" }],
};
test("curriculum JSON and ZIP round trip preserve the lesson and assets", async () => {
  const p = await decode(new Blob([JSON.stringify(pack)]));
  expect(await decode(await encode(p))).toEqual(p);
});
test("reject bad links, assets, keys, versions and incomplete tracks", () => {
  for (const patch of [
    { formatVersion: 2 },
    { version: 0 },
    { benchmarkLessons: ["absent"] },
    { questions: [example[0]] },
    { assets: [{ name: "../file.html", text: "X" }] },
    {
      lessons: [
        {
          ...pack.lessons[0],
          sources: [
            { ...pack.lessons[0].sources[0], href: "javascript:alert(1)" },
          ],
        },
      ],
    },
  ])
    expect(() => validate({ ...pack, ...patch })).toThrow();
});
test("reject oversized and unexpected ZIP entries", async () => {
  await expect(decode(new Blob([new Uint8Array(8388609)]))).rejects.toThrow(
    /8 MiB/,
  );
  for (const path of [
    "../manifest.json",
    "assets/test.html",
    "lessons/script.js",
  ]) {
    const writer = new ZipWriter(new BlobWriter(), {
      level: 0,
      useWebWorkers: false,
    });
    await writer.add(path, new TextReader("content"));
    await expect(decode(await writer.close())).rejects.toThrow();
  }
});
test("read a deflated pack produced outside the app", async () => {
  const { questions, flashcards, labs, reference, assets, lessons, ...info } =
    pack;
  const [{ body, ...lesson }] = lessons;
  const writer = new ZipWriter(new BlobWriter(), {
    level: 6,
    useWebWorkers: false,
  });
  for (const [key, value] of Object.entries({
    manifest: { ...info, lessons: [lesson] },
    questions,
    flashcards,
    labs,
    reference,
  })) {
    await writer.add(key + ".json", new TextReader(JSON.stringify(value)));
  }
  await writer.add("lessons/ownership.md", new TextReader(body));
  await writer.add("assets/counts.csv", new TextReader(assets[0].text));
  expect(await decode(await writer.close())).toEqual(validate(pack));
});

import { backup, previewRestore } from "../src/lib/snapshot";
test("library backups preserve assets and detached history, and validate each record", async () => {
  const empty = { packs: [], progress: new Map<string, string>() };
  const p = validate(pack);
  const state = { ...fresh(), completedLessonIds: ["ownership"] };
  const data = {
    packs: [p],
    progress: new Map([
      ["pack." + p.id, JSON.stringify(state)],
      ["pack.removed", JSON.stringify(state)],
    ]),
  };
  const file = backup(data, []);
  const restored = await previewRestore(file, empty, []);
  expect(restored.progress).toEqual(data.progress);
  expect(restored.packs).toEqual(data.packs);
  const original = JSON.parse(await file.text());
  const record = original.progress[0];
  for (const patch of [
    { version: 2 },
    { packs: [p, p] },
    { packs: [p, { ...p, id: "other", questions: [] }] },
    { progress: [record, record] },
    { progress: [{ ...record, track: "other.settings" }] },
    {
      progress: [
        { ...record, state: { ...state, completedLessonIds: ["missing"] } },
      ],
    },
    {
      progress: [{ ...record, state: { ...state, settings: { dark: "no" } } }],
    },
  ]) {
    await expect(
      previewRestore(
        new Blob([JSON.stringify({ ...original, ...patch })]),
        empty,
        [],
      ),
    ).rejects.toThrow();
  }
  const incompatible = {
    packs: [],
    progress: new Map([
      [
        "pack." + p.id,
        JSON.stringify({ ...state, completedLessonIds: ["missing"] }),
      ],
    ]),
  };
  await expect(
    previewRestore(
      backup({ packs: [p], progress: new Map() }, []),
      incompatible,
      [],
    ),
  ).rejects.toThrow(/incompatible/);
});
