import { state, catalog } from "./storage";
import { assessment, accuracy } from "./study";
const report = assessment(state.attempts);
function target(label: string, value: string, met: boolean) {
  const line = document.createElement("div");
  line.className = "item";
  line.textContent = (met ? "✓ " : "") + label;
  const info = document.createElement("span");
  info.textContent = value;
  line.append(info);
  document.querySelector("#targets")!.append(line);
}
for (const [label, done, total] of [
  ["All core lessons", state.completedLessonIds.length, catalog.lessons.length],
  ["All labs", state.completedLabIds.length, catalog.labs.length],
] as const)
  target(label, done + " / " + total, done === total);
target(
  "Latest fresh set · target 80%",
  report.complete.length ? accuracy(report.complete) : "Need 30 first attempts",
  report.passed,
);
const cases: { title: string; id: string }[] = JSON.parse(
  document.querySelector<HTMLElement>("#benchmark")!.dataset.scenarios!,
);
for (const c of cases) {
  const score = state.attempts.findLast(
    (a) => a.questionId === c.id,
  )?.selfRating;
  target(
    c.title + " · target 4/5",
    score === undefined ? "No rating" : "Self-rated " + score + "/5",
    (score ?? 0) >= 4,
  );
}
document.querySelector("#sample")!.textContent =
  report.partial.length +
  " of 30 in progress. Only unused objective questions count. Retrying a question never changes its first result.";
const schedule = document.querySelector<HTMLElement>("#schedule")!;
const list: { id: string; front: string; href: string }[] = JSON.parse(
  schedule.dataset.list!,
);
const times = new Map(state.reviewRecords.map((r) => [r.cardId, r.dueAt]));
for (const card of list.sort(
  (a, b) => (times.get(a.id) ?? Infinity) - (times.get(b.id) ?? Infinity),
)) {
  const link = document.createElement("a");
  link.href = card.href;
  link.className = "item";
  const due = times.get(card.id);
  link.textContent =
    (due === undefined
      ? "New"
      : due <= Date.now()
        ? "Due"
        : new Date(due).toLocaleString()) +
    " · " +
    card.front;
  schedule.append(link);
}
