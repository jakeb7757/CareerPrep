import type { Question as Entry } from "./content";
import { state, save } from "./storage";
import { shuffle, grade, assessment, mixed } from "./study";
type Question = Entry & {
  moduleId: string;
  id: string;
  lesson: string;
  href: string;
};
const get = (id: string) => document.getElementById(id)!;
const root = get("quiz"),
  lesson = root.dataset.lesson;
const bank: Question[] = JSON.parse(root.dataset.bank!);
const setup = get("setup") as HTMLFormElement | null,
  form = get("answer") as HTMLFormElement;
const choices = get("choices"),
  feedback = get("feedback"),
  next = get("next");
let queue: Question[] = [],
  i = 0,
  right = 0,
  ratings: number[] = [];
const interview = root.dataset.interview === "yes";
let testing = false,
  seconds = 0,
  clock = 0,
  previous = 0;
const kind = setup?.querySelector<HTMLSelectElement>("[name=kind]");
const mode = new URLSearchParams(location.search).get("mode");
if (kind && setup)
  kind.onchange = () => {
    for (const select of setup.querySelectorAll<HTMLSelectElement>(
      "[name=topic],[name=size]",
    )) {
      select.disabled = kind.value === "assessment";
      if (select.disabled) select.value = select.name === "topic" ? "" : "30";
    }
  };
if (kind && (mode === "assessment" || mode === "missed")) {
  kind.value = mode;
  kind.dispatchEvent(new Event("change"));
}
const rehearsal = interview && mode === "benchmark";
if (rehearsal && setup) {
  setup
    .querySelectorAll<HTMLSelectElement>("[name=topic],[name=size]")
    .forEach((el) => (el.parentElement!.hidden = true));
  get("notice").textContent = "Representative cases";
}
function runClock() {
  window.clearInterval(clock);
  const timer = get("timer");
  timer.textContent = "";
  if (!seconds) return;
  const deadline = Date.now() + seconds * 1000;
  const update = () => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    timer.textContent = left
      ? left + " seconds left"
      : "Time reached · finish your answer";
    if (!left) window.clearInterval(clock);
  };
  update();
  clock = window.setInterval(update, 250);
}
function add(tag: string, text: string, parent = feedback) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function start(items: Question[]) {
  queue = items;
  i = right = 0;
  ratings = [];
  if (setup) setup.hidden = true;
  show();
}
if (setup)
  setup.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(setup),
      kind = interview ? "scenario" : data.get("kind"),
      topic = data.get("topic");
    seconds = Number(data.get("seconds"));
    if (rehearsal) {
      start(
        bank.filter(
          (q) =>
            JSON.parse(root.dataset.cases!).includes(q.lessonId) &&
            bank.find((first) => first.lessonId === q.lessonId)?.id === q.id,
        ),
      );
      return;
    }
    testing = kind === "assessment";
    if (testing) {
      const used = new Set(state.attempts.map((a) => a.questionId));
      const available = bank.filter(
        (q) => q.type !== "scenario" && !used.has(q.id),
      );
      const { partial } = assessment(state.attempts);
      previous = partial.length;
      const needed = 30 - previous;
      const selected = mixed(available, needed);
      const covered = new Set(
        [
          ...selected,
          ...bank.filter((q) => partial.some((a) => a.questionId === q.id)),
        ].map((q) => q.moduleId),
      );
      if (
        selected.length < needed ||
        covered.size < Math.min(2, new Set(bank.map((q) => q.moduleId)).size)
      ) {
        get("notice").textContent =
          "Not enough fresh questions across modules. " +
          available.length +
          " unused, " +
          needed +
          " needed. Regular practice remains available.";
        return;
      }
      get("notice").textContent = "";
      start(selected);
      return;
    }
    previous = 0;
    const items = bank.filter(
      (q) =>
        (!topic || q.moduleId === topic) &&
        (kind === "scenario"
          ? q.type === "scenario"
          : kind === "missed"
            ? state.attempts.findLast((a) => a.questionId === q.id)?.result ===
              false
            : q.type !== "scenario"),
    );
    if (!items.length) {
      get("notice").textContent =
        "No matching questions. Try a different session.";
      return;
    }
    get("notice").textContent = "";
    start(shuffle(items).slice(0, Number(data.get("size"))));
  };
function show() {
  const q = queue[i];
  runClock();
  form.hidden = false;
  next.hidden = true;
  feedback.replaceChildren();
  choices.replaceChildren();
  get("number").textContent =
    "Question " + (previous + i + 1) + " of " + (previous + queue.length);
  get("prompt").textContent = q.prompt;
  get("submit").textContent =
    q.type === "scenario" ? "Reveal model answer" : "Check answer";
  if (q.type === "scenario") {
    add("p", "Answer aloud or type here. Your text is never saved.", choices);
    const box = document.createElement("textarea");
    box.setAttribute("aria-label", "Your response");
    choices.append(box);
    const label = add("label", "", choices),
      check = document.createElement("input");
    check.type = "checkbox";
    check.required = true;
    label.append(check, "I’ve finished my attempt");
  } else {
    add(
      "p",
      q.type === "multiple" ? "Select all that apply." : "Choose one answer.",
      choices,
    );
    for (const o of shuffle(q.options)) {
      const label = add("label", "", choices),
        input = document.createElement("input");
      input.type = q.type === "single" ? "radio" : "checkbox";
      input.name = "option";
      input.value = o.id;
      label.append(input, o.text);
    }
  }
  if (!lesson || i) get("prompt").focus();
}
function record(q: Question, result: boolean | null, selfRating?: number) {
  state.attempts.push({
    questionId: q.id,
    timestamp: Date.now(),
    mode: testing
      ? "assessment"
      : interview
        ? "interview"
        : lesson
          ? "lesson"
          : "practice",
    result,
    selfRating,
  });
  save();
  const link = document.createElement("a");
  link.href = q.href;
  link.textContent = "Review · " + q.lesson;
  feedback.append(link);
  next.hidden = false;
  next.textContent =
    i + 1 === queue.length ? "Finish session" : "Next question";
}
form.onsubmit = (e) => {
  e.preventDefault();
  const q = queue[i],
    selected = new FormData(form).getAll("option").map(String);
  if (q.type !== "scenario" && !selected.length) {
    feedback.textContent = "Choose an answer first.";
    return;
  }
  window.clearInterval(clock);
  feedback.replaceChildren();
  form.hidden = true;
  add("strong", q.prompt);
  if (q.type === "scenario") {
    const response = choices.querySelector("textarea")?.value.trim();
    if (response) add("p", "Your answer — " + response);
    choices.replaceChildren();
    add("h3", "Model answer");
    add("p", q.modelAnswer);
    add("p", "Essential points — " + q.rubric.join(" · "));
    add("p", "Common error — " + q.error);
    add("p", "Follow-up — " + q.follow);
    add("h3", "Self-assessment");
    const group = add("div", "");
    [
      "No answer",
      "Incorrect",
      "Major gaps",
      "Basic approach",
      "Mostly complete",
      "Clear, accurate and qualified",
    ].forEach((name, n) => {
      const btn = add("button", n + " · " + name, group);
      btn.onclick = () => {
        group.textContent = "Self-assessed " + n + "/5";
        ratings.push(n);
        record(q, null, n);
        next.focus();
      };
    });
  } else {
    const ok = grade(q.correctOptionIds, selected);
    if (ok) right++;
    add("h3", ok ? "Correct" : "Incorrect");
    for (const o of q.options) {
      const p = add("p", "");
      add(
        "strong",
        (q.correctOptionIds.includes(o.id) ? "Correct" : "Incorrect") +
          (selected.includes(o.id) ? " · selected" : "") +
          " — " +
          o.text,
        p,
      );
      p.append(" — " + o.reason);
    }
    record(q, ok);
  }
  const heading = feedback.querySelector("h3")!;
  heading.tabIndex = -1;
  heading.focus();
};
next.onclick = () => {
  if (++i < queue.length) {
    show();
    return;
  }
  next.hidden = true;
  feedback.replaceChildren();
  const h = add("h2", "Session complete");
  h.tabIndex = -1;
  h.focus();
  if (testing) {
    const report = assessment(state.attempts);
    add(
      "p",
      report.complete.filter((a) => a.result).length +
        " / 30 fresh objective answers correct · " +
        (report.passed ? "80% target met" : "Below 80% target"),
    );
  } else if (i > ratings.length)
    add(
      "p",
      right + " / " + (i - ratings.length) + " objective answers correct",
    );
  if (ratings.length)
    add("p", "Self-assessed scores out of 5 — " + ratings.join(", "));
  if (setup) setup.hidden = false;
  else add("button", "Try again").onclick = () => start(queue);
};
if (lesson)
  start([
    ...bank.filter((q) => q.type !== "scenario"),
    ...bank.filter((q) => q.type === "scenario"),
  ]);
