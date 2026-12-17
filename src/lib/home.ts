import { change, list } from "./library";
import { validate, encode, decode, download, type Pack } from "./pack";
import { generate } from "./prompt";
const at = (id: string) => document.getElementById(id)!;
const field = (id: string) => at(id) as HTMLTextAreaElement;
const message = at("message");
const review = at("review");
const form = document.querySelector("form")!;
const prompt = field("prompt");
function clear() {
  at("output").hidden = true;
  prompt.value = "";
  at("copied").textContent = "";
}
form.onreset = clear;
form.oninput = clear;
form.onsubmit = (e) => {
  e.preventDefault();
  const values = new FormData(form);
  if (!String(values.get("jobDescription")).trim()) return;
  prompt.value = generate(values);
  at("output").hidden = false;
  prompt.focus();
};
at("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(prompt.value);
    at("copied").textContent = "Copied";
  } catch {
    prompt.select();
    at("copied").textContent = "Press Ctrl+C or ⌘C to copy";
  }
};
at("save").onclick = () =>
  download(
    new Blob([prompt.value], { type: "text/plain" }),
    "careerprep-prompt.txt",
  );
function summary(p: Pack) {
  return [
    p.modules.length + " modules",
    p.lessons.length + " lessons",
    p.questions.length + " questions",
    p.flashcards.length + " cards",
    p.labs.length + " labs",
  ].join(" · ");
}
function error(err: unknown) {
  return String(err).slice(0, 500);
}
async function exportPack(load: () => Promise<Pack>) {
  try {
    const p = await load();
    download(await encode(p), p.id + ".careerprep");
  } catch (e) {
    at("notice").textContent = error(e);
  }
}
for (const btn of document.querySelectorAll<HTMLButtonElement>(
  "[data-builtin]",
)) {
  btn.onclick = () =>
    exportPack(async () =>
      validate(
        await (
          await fetch(
            import.meta.env.BASE_URL +
              "library/files/" +
              btn.dataset.builtin +
              ".json",
          )
        ).json(),
      ),
    );
}
async function refresh() {
  const packs = await list();
  const grid = at("installed");
  grid.replaceChildren();
  for (const p of packs) {
    const section = document.createElement("section");
    function add<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
      const node = document.createElement(tag);
      node.textContent = text;
      section.append(node);
      return node;
    }
    add("small", "On this device · v" + p.version);
    add("h2", p.name);
    add("p", p.description);
    add("p", summary(p));
    const link = add("a", "Open track →");
    link.className = "button";
    link.href = import.meta.env.BASE_URL + "library/view/?id=" + p.id;
    const exp = add("button", "Export pack");
    exp.className = "quiet";
    exp.onclick = () => exportPack(async () => p);
    const remove = add("button", "Remove");
    remove.className = "quiet";
    remove.onclick = async () => {
      if (
        !confirm(
          "Remove " +
            p.name +
            " from this browser? Study progress is retained for reinstallation.",
        )
      )
        return;
      try {
        await change(p, p.version, true);
        await refresh();
      } catch (e) {
        at("notice").textContent = error(e);
      }
    };
    grid.append(section);
  }
}
refresh().catch(
  () =>
    (at("notice").textContent =
      "Cannot open the local library. Enable site storage and reload."),
);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
let generation = 0;
function cancel() {
  generation++;
  review.hidden = true;
  message.textContent = "";
}
at("cancel").onclick = cancel;
field("raw").oninput = cancel;
async function preview(file: Blob) {
  cancel();
  const token = generation;
  message.textContent = "Validating…";
  try {
    const p = await decode(file);
    const previous = (await list()).find((item) => item.id === p.id);
    if (token !== generation) return;
    if (previous && previous.version >= p.version)
      throw Error(
        "Already installed. Increase the version to update " +
          p.id +
          " or choose a different ID.",
      );
    review.querySelector("h3")!.textContent =
      p.name + " · " + p.id + " · v" + p.version;
    const [desc, counts] = review.querySelectorAll("p");
    desc.textContent = p.description;
    counts.textContent = summary(p);
    message.textContent = previous
      ? "This replaces version " +
        previous.version +
        ". Existing progress must still match."
      : "Ready to install in this browser.";
    review.hidden = false;
    at("install").textContent = previous ? "Update track" : "Install track";
    at("install").onclick = async () => {
      if (
        previous &&
        !confirm(
          "Replace " + previous.name + " with version " + p.version + "?",
        )
      )
        return;
      try {
        await change(p, previous?.version);
        cancel();
        field("raw").value = "";
        await refresh();
        message.textContent = "Installed " + p.name;
        at("installed").scrollIntoView();
      } catch (e) {
        message.textContent = error(e);
      }
    };
  } catch (e) {
    if (token === generation) message.textContent = error(e);
  }
}
const file = at("file") as HTMLInputElement;
file.onchange = () => {
  const f = file.files?.[0];
  file.value = "";
  if (f) preview(f);
};
at("preview").onclick = () => preview(new Blob([field("raw").value.trim()]));
