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
