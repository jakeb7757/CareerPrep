import { backup, snapshot, previewRestore, restore } from "./snapshot";
import type { Catalog } from "./study";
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

const builtins: Catalog[] = JSON.parse(at("backup").dataset.catalogs!);
const status = at("backup-message");
const chooser = at("backup-file") as HTMLInputElement;
const panel = at("backup-review");
const apply = at("backup-restore") as HTMLButtonElement;
const saveBackup = at("backup-save") as HTMLButtonElement;
function resetPreview() {
  panel.hidden = true;
  apply.onclick = null;
  chooser.value = "";
  at("backup-items").replaceChildren();
  status.textContent = "";
}
at("backup-cancel").onclick = resetPreview;
saveBackup.onclick = async () => {
  saveBackup.disabled = true;
  try {
    const data = await snapshot();
    if (!data.packs.length && !data.progress.size) {
      status.textContent =
        "No installed packs or saved progress to back up yet.";
      return;
    }
    download(
      backup(data, builtins),
      "careerprep-library-" + new Date().toISOString().slice(0, 10) + ".json",
    );
    status.textContent = "Backup prepared. Check your browser downloads.";
  } catch (e) {
    status.textContent = error(e);
  } finally {
    saveBackup.disabled = false;
  }
};
chooser.onchange = async () => {
  const selected = chooser.files?.[0];
  resetPreview();
  if (!selected) return;
  chooser.disabled = true;
  status.textContent = "Checking backup…";
  try {
    const before = await snapshot();
    const next = await previewRestore(selected, before, builtins);
    at("backup-summary").textContent =
      new Date(next.createdAt).toLocaleString() +
      " · Packs " +
      next.packs.length +
      " · Progress records " +
      next.progress.size;
    for (const detail of next.details) {
      const row = document.createElement("li");
      row.textContent = detail;
      at("backup-items").append(row);
    }
    status.textContent = "";
    panel.hidden = false;
    apply.onclick = async () => {
      if (
        !confirm(
          "Restore the listed packs and study history? Matching records will be overwritten.",
        )
      )
        return;
      resetPreview();
      chooser.disabled = true;
      saveBackup.disabled = true;
      status.textContent = "Restoring library…";
      try {
        await restore(next, before);
        cancel();
        status.textContent =
          "Library restored. Open a track to continue studying.";
        await refresh().catch(() => {
          status.textContent =
            "Library restored. Reload to refresh the track list.";
        });
      } catch (e) {
        status.textContent = "Restore failed. " + error(e);
      } finally {
        chooser.disabled = false;
        saveBackup.disabled = false;
      }
    };
  } catch (e) {
    status.textContent = "Cannot restore this file. " + error(e);
  } finally {
    chooser.disabled = false;
  }
};
