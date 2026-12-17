import { catalog, state } from "./storage";
import { stats, accuracy, weak } from "./study";
const get = (s: string) => document.getElementById(s)!;
const topics: { title: string; url: string; ids: string[] }[] = JSON.parse(
  get("results").dataset.topics!,
);
function line(id: string, name: string, value: string, href?: string) {
  const row = document.createElement(href ? "a" : "div");
  if (href) row.setAttribute("href", href);
  row.className = "item";
  row.textContent = name;
  const info = document.createElement("span");
  info.textContent = value;
  row.append(info);
  get(id).append(row);
}
const { first, repeat } = stats(state.attempts);
line("scores", "First attempts", accuracy(first));
line("scores", "Repeats", accuracy(repeat));
line(
  "scores",
  "Labs · self-reported",
  state.completedLabIds.length + " / " + catalog.labs.length,
);
const ratings = state.attempts.filter((a) => a.result === null);
line(
  "scores",
  "Scenarios · self-rated",
  ratings.length
    ? (ratings.reduce((n, a) => n + a.selfRating!, 0) / ratings.length).toFixed(
        1,
      ) + " / 5"
    : "No ratings",
);
get("reviews").textContent =
  state.reviewRecords.filter((r) => r.dueAt <= Date.now()).length +
  " due · " +
  (catalog.cards.length - state.reviewRecords.length) +
  " new cards →";
let eligible = 0;
for (const t of topics) {
  const rows = state.attempts.filter(
    (a) => a.result !== null && t.ids.includes(a.questionId),
  );
  const low = weak(rows);
  if (low !== null) eligible++;
  if (low || get("weak").dataset.full === "yes")
    line(
      "weak",
      t.title,
      low === null
        ? "Insufficient evidence"
        : (low ? "Review · " : "") + accuracy(rows),
      t.url,
    );
}
if (!get("weak").children.length)
  get("weak").textContent = eligible
    ? "No weak topics among assessed lessons."
    : "Insufficient evidence. Try a lesson check.";
if (!state.attempts.length)
  get("recent").textContent =
    "Complete a knowledge check to see your results here.";
for (const a of state.attempts.slice(-5).reverse()) {
  const t = topics.find((t) => t.ids.includes(a.questionId))!;
  line(
    "recent",
    t.title,
    (a.result === null
      ? "Self-rated " + a.selfRating + "/5"
      : a.result
        ? "Correct"
        : "Incorrect") +
      " · " +
      new Date(a.timestamp).toLocaleDateString(),
    t.url,
  );
}
