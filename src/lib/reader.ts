import MarkdownIt from "markdown-it";
import { catalog, get } from "./library";
import { download, type Pack } from "./pack";
const params = new URLSearchParams(location.search);
const id = params.get("id") || "";
const view = params.get("view") || "overview";
const byId = (id: string) => document.getElementById(id)!;
const body = byId("content");
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  label = "",
  parent = body,
) {
  const node = document.createElement(tag);
  node.textContent = label;
  parent.append(node);
  return node;
}
function path(section: string, key?: string) {
  const q = new URLSearchParams({ id, view: section });
  if (key) q.set("key", key);
  return import.meta.env.BASE_URL + "library/view/?" + q;
}
const lessonUrl = (key: string) => path("learn", key);
function link(text: string, href: string, parent = body) {
  const a = el("a", text, parent);
  a.href = href;
  a.className = "item";
  return a;
}
function mount(name: string) {
  body.append(
    (byId("tpl-" + name) as HTMLTemplateElement).content.cloneNode(true),
  );
}
function title(text: string) {
  document.querySelector("h1")!.textContent = text;
  document.title = text + " · CareerPrep";
}
function markdown(source: string, parent: HTMLElement) {
  // No raw HTML, automatic links, external images or active embeds.
  const md = new MarkdownIt({
    html: false,
    linkify: false,
    maxNesting: 16,
  }).disable("image");
  const doc = new DOMParser().parseFromString(md.render(source), "text/html");
  for (const a of doc.querySelectorAll("a")) {
    const href = a.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(href)) a.removeAttribute("href");
    a.rel = "noreferrer";
  }
  parent.append(...doc.body.childNodes);
}
async function open(p: Pack) {
  const root = byId("catalog");
  const ids = catalog(p);
  root.dataset.ids = JSON.stringify(ids);
  root.dataset.track = ids.track;
  byId("track").textContent = p.name + " · v" + p.version;
  const { state } = await import("./storage");
  const key = params.get("key");
  const lessons = new Map(p.lessons.map((l) => [l.id, l]));
  const bank = p.questions.map((q) => {
    const lesson = lessons.get(q.lessonId)!;
    return {
      ...q,
      moduleId: lesson.moduleId,
      lesson: lesson.title,
      href: lessonUrl(lesson.id),
    };
  });
  function assets() {
    if (!p.assets.length) return;
    const group = el("section");
    el("h2", "Practice files", group);
    for (const asset of p.assets)
      el("button", "Download " + asset.name, group).onclick = () =>
        download(new Blob([asset.text], { type: "text/plain" }), asset.name);
  }
  async function quiz(lesson?: string) {
    mount("quiz");
    const panel = byId("quiz"),
      setup = byId("setup");
    panel.dataset.interview = view === "interview" ? "yes" : "no";
    panel.dataset.cases = JSON.stringify(p.benchmarkLessons);
    let items = bank;
    if (lesson) {
      setup.remove();
      panel.dataset.lesson = lesson;
      const first = bank.find(
        (q) => q.lessonId === lesson && q.type !== "scenario",
      );
      items = bank.filter(
        (q) => q.lessonId === lesson && (q.type === "scenario" || q === first),
      );
    } else {
      const topic = setup.querySelector<HTMLSelectElement>("[name=topic]")!;
      for (const m of p.modules) topic.add(new Option(m.title, m.id));
      if (view === "interview") {
        setup.querySelector("[name=kind]")!.parentElement!.remove();
        setup.querySelector("button")!.textContent = "Start interview";
        items = bank.filter((q) => q.type === "scenario");
      }
    }
    panel.dataset.bank = JSON.stringify(items);
    await import("./quiz");
  }
  async function results() {
    mount("results");
    byId("reviews").setAttribute("href", path("flashcards"));
    byId("results").dataset.topics = JSON.stringify(
      p.lessons.map((l) => ({
        title: l.title,
        url: lessonUrl(l.id),
        ids: bank.filter((q) => q.lessonId === l.id).map((q) => q.id),
      })),
    );
    await import("./results");
  }
  switch (view) {
    case "learn":
      if (key) {
        const l = lessons.get(key);
        if (!l) throw Error("Unknown lesson");
        title(l.title);
        const article = el("article");
        el("small", l.estimatedMinutes + " min", article);
        for (const goal of l.objectives) el("p", goal, article);
        markdown(l.body, article);
        const refs = el("details", "", article);
        el("summary", "Sources", refs);
        for (const source of l.sources)
          link(source.title + " · " + source.verified, source.href, refs).rel =
            "noreferrer";
        el("button", "Mark complete", article).dataset.complete = l.id;
        const next = p.lessons[p.lessons.indexOf(l) + 1];
        if (next) link("Next · " + next.title, lessonUrl(next.id), article);
        assets();
        el("h2", "Knowledge check");
        await quiz(key);
        break;
      }
      title("Lessons");
      for (const m of p.modules) {
        const section = el("section");
        el("h2", m.title, section);
        el("p", m.description, section);
        el("p", "Job focus · " + m.jobResponsibilities.join(", "), section);
        for (const l of p.lessons.filter((l) => l.moduleId === m.id))
          link(
            (state.completedLessonIds.includes(l.id) ? "✓ " : "") + l.title,
            lessonUrl(l.id),
            section,
          );
      }
      break;
    case "practice":
    case "interview":
      title(view === "practice" ? "Practice" : "Interview rehearsal");
      await quiz();
      break;
    case "flashcards":
      title("Flashcards");
      mount("deck");
      byId("deck").dataset.cards = JSON.stringify(
        p.flashcards.map((data) => ({ id: data.id, data })),
      );
      await import("./deck");
      break;
    case "labs": {
      title("Offline labs");
      const l = p.labs.find((row) => row.id === key);
      if (l) {
        title(l.title);
        const article = el("article");
        link(
          "First read · " + lessons.get(l.prerequisites)!.title,
          lessonUrl(l.prerequisites),
          article,
        );
        el("h2", l.objective, article);
        el("p", l.estimatedMinutes + " min · " + l.safetyNotes, article);
        el("pre", l.evidence, article);
        for (const task of l.prompts) el("p", task, article);
        for (const [i, hint] of [...l.hints, l.solution].entries()) {
          const detail = el("details", "", article);
          el(
            "summary",
            i === l.hints.length ? "Solution" : "Hint " + (i + 1),
            detail,
          );
          el("p", hint, detail);
        }
        el("h3", "Reflect", article);
        el("p", l.reflection, article);
        el("p", l.cleanup, article);
        const btn = el("button", "Mark complete", article);
        btn.dataset.kind = "lab";
        btn.dataset.complete = l.id;
      } else
        for (const lab of p.labs)
          link(
            (state.completedLabIds.includes(lab.id) ? "✓ " : "") + lab.title,
            path("labs", lab.id),
          );
      assets();
      break;
    }
    case "reference":
      title("Field reference");
      assets();
      for (const item of p.reference) {
        const card = el("section");
        el("h2", item.title, card);
        el("p", item.body, card).style.whiteSpace = "pre-wrap";
      }
      break;
    case "progress":
      title("Progress");
      mount("benchmark");
      byId("benchmark").dataset.scenarios = JSON.stringify(
        p.benchmarkLessons.map((k) => ({
          title: lessons.get(k)!.title,
          id: bank.find((q) => q.lessonId === k && q.type === "scenario")!.id,
        })),
      );
      byId("schedule").dataset.list = JSON.stringify(
        p.flashcards.map((c) => ({ ...c, href: lessonUrl(c.lessonId) })),
      );
      for (const l of p.labs)
        link(l.title, path("labs", l.id), byId("checklist")).append(
          Object.assign(document.createElement("span"), {
            textContent: state.completedLabIds.includes(l.id)
              ? "Complete"
              : "Open",
          }),
        );
      await import("./benchmark");
      await results();
      mount("backup");
      await import("./backup");
      break;
    default: {
      title(p.name);
      const hero = el("section");
      hero.className = "hero";
      el("p", p.description, hero);
      const next = p.lessons.find(
        (l) => !state.completedLessonIds.includes(l.id),
      );
      el(
        "small",
        state.completedLessonIds.length +
          " / " +
          p.lessons.length +
          " lessons complete",
        hero,
      );
      el("h2", next?.title ?? "Review your progress", hero);
      link(
        next ? "Start lesson →" : "Progress →",
        next ? lessonUrl(next.id) : path("progress"),
        hero,
      ).className = "button";
      link("Browse all lessons", path("learn"));
      await results();
    }
  }
  document.querySelectorAll<HTMLAnchorElement>("a[data-path]").forEach((a) => {
    const [target, mode] = a.dataset.path!.split("?");
    a.href = path(target) + (mode ? "&" + mode : "");
    if (target === view) a.setAttribute("aria-current", "page");
  });
  await import("./layout");
  (byId("theme") as HTMLButtonElement).disabled = false;
  body.hidden = false;
}
get(id)
  .then(open)
  .catch((error) => {
    title("Cannot open this track");
    byId("warning").textContent = String(error);
  });
