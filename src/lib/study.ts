export type Attempt = {
  questionId: string;
  timestamp: number;
  mode: "practice" | "lesson" | "interview" | "assessment";
  result: boolean | null;
  selfRating?: number;
};
export const delays = {
  Again: 10 * 60_000,
  Hard: 86400000,
  Good: 259200000,
  Easy: 604800000,
};
export type Rating = keyof typeof delays;
export function fresh() {
  return {
    schemaVersion: 1,
    completedLessonIds: [] as string[],
    completedLabIds: [] as string[],
    attempts: [] as Attempt[],
    reviewRecords: [] as { cardId: string; dueAt: number; rating: Rating }[],
    settings: { dark: false },
  };
}
export type Progress = ReturnType<typeof fresh>;
export const grade = (keys: string[], selected: string[]) =>
  keys.length === selected.length && keys.every((k) => selected.includes(k));
export function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function stats(rows: Attempt[]) {
  const seen = new Set<string>(),
    first: Attempt[] = [],
    repeat: Attempt[] = [];
  for (const row of rows)
    if (row.result !== null) {
      (seen.has(row.questionId) ? repeat : first).push(row);
      seen.add(row.questionId);
    }
  return { first, repeat };
}
export function accuracy(rows: Attempt[]) {
  return rows.length
    ? Math.round((rows.filter((a) => a.result).length * 100) / rows.length) +
        "% · " +
        rows.length +
        " tried"
    : "No attempts";
}
export const weak = (rows: Attempt[]) =>
  rows.length < 3
    ? null
    : rows.filter((a) => a.result).length / rows.length < 0.8;
export const due = (rating: Rating, now: number) => now + delays[rating];
export type Catalog = {
  track?: string;
  lessons: string[];
  labs: string[];
  cards: string[];
  objective: string[];
  scenario: string[];
};
export function parse(
  raw: string,
  c: Catalog | { track: string; detached: true },
  importing = false,
): Progress {
  const { track, ...p }: Progress & { track?: string } = JSON.parse(raw);
  if (
    (track !== undefined && track !== c.track) ||
    (importing && c.track !== undefined && track === undefined)
  )
    throw Error("Wrong track");
  const only = (obj: object, keys: string[]) =>
    Object.keys(obj).every((k) => keys.includes(k));
  // Removed tracks keep their history. Validate ID syntax until the pack is reinstalled.
  const allowed = (id: string, kind: Exclude<keyof Catalog, "track">) =>
    "detached" in c
      ? typeof id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)
      : c[kind].includes(id);
  const ids = (a: string[], kind: Exclude<keyof Catalog, "track">) =>
    Array.isArray(a) &&
    new Set(a).size === a.length &&
    a.every((id) => allowed(id, kind));
  const time = (n: number) =>
    Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
  if (
    p.schemaVersion !== 1 ||
    !only(p, Object.keys(fresh())) ||
    !only(p.settings, ["dark"]) ||
    typeof p.settings.dark !== "boolean" ||
    !ids(p.completedLessonIds, "lessons") ||
    !ids(p.completedLabIds, "labs") ||
    !Array.isArray(p.attempts) ||
    !p.attempts.every(
      (a) =>
        only(a, ["questionId", "timestamp", "mode", "result", "selfRating"]) &&
        time(a.timestamp) &&
        ["practice", "lesson", "interview", "assessment"].includes(a.mode) &&
        (a.mode !== "assessment" || a.result !== null) &&
        (a.mode !== "interview" || a.result === null) &&
        (a.result === null
          ? allowed(a.questionId, "scenario") &&
            [0, 1, 2, 3, 4, 5].includes(a.selfRating!)
          : allowed(a.questionId, "objective") &&
            typeof a.result === "boolean" &&
            a.selfRating === undefined),
    ) ||
    !Array.isArray(p.reviewRecords) ||
    !ids(
      p.reviewRecords.map((r) => r.cardId),
      "cards",
    ) ||
    !p.reviewRecords.every(
      (r) =>
        only(r, ["cardId", "dueAt", "rating"]) &&
        time(r.dueAt) &&
        typeof r.rating === "string" &&
        Object.hasOwn(delays, r.rating),
    )
  )
    throw Error("Invalid progress");
  return p;
}

// Count only the first ever response to each objective, across every mode.
// Blocks of 30 let an interrupted assessment resume without reusing a prompt.
export function assessment(attempts: Attempt[]) {
  const rows = stats(attempts).first.filter((a) => a.mode === "assessment");
  const end = rows.length - (rows.length % 30);
  const complete = rows.slice(Math.max(0, end - 30), end);
  return {
    complete,
    partial: rows.slice(end),
    passed:
      complete.length === 30 && complete.filter((a) => a.result).length >= 24,
  };
}
export function mixed<T extends { moduleId: string }>(
  items: T[],
  limit: number,
) {
  const pools = new Map<string, T[]>();
  for (const item of shuffle(items)) {
    const pool = pools.get(item.moduleId) ?? [];
    pool.push(item);
    pools.set(item.moduleId, pool);
  }
  const picked: T[] = [];
  while (picked.length < limit && pools.size) {
    for (const [key, pool] of pools) {
      picked.push(pool.pop()!);
      if (!pool.length) pools.delete(key);
      if (picked.length === limit) break;
    }
  }
  return picked;
}
