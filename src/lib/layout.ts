import { state, save } from "./storage";
const theme = document.querySelector("button#theme")!;
function paint() {
  document.documentElement.classList.toggle("dark", state.settings.dark);
  theme.textContent = state.settings.dark ? "Light mode" : "Dark mode";
}
paint();
theme.addEventListener("click", () => {
  state.settings.dark = !state.settings.dark;
  save();
  paint();
});
document
  .querySelectorAll<HTMLButtonElement>("[data-complete]")
  .forEach((btn) => {
    const list =
      btn.dataset.kind === "lab"
        ? state.completedLabIds
        : state.completedLessonIds;
    const id = btn.dataset.complete!;
    function label() {
      btn.textContent = list.includes(id)
        ? "✓ Completed · Undo"
        : "Mark complete";
    }
    label();
    btn.onclick = () => {
      if (list.includes(id)) list.splice(list.indexOf(id), 1);
      else list.push(id);
      save();
      label();
    };
  });
document.querySelectorAll<HTMLElement>("[data-status]").forEach((e) => {
  if (
    [...state.completedLabIds, ...state.completedLessonIds].includes(
      e.dataset.status!,
    )
  )
    e.textContent = "✓ Complete";
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
