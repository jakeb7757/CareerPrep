import { fresh, parse, type Catalog, type Progress } from "./study";
export const track =
  document.querySelector<HTMLElement>("#catalog")!.dataset.track!;
const key = "careerprep." + track + ".v1";
export const catalog: Catalog = Object.assign(
  { track },
  JSON.parse(document.querySelector<HTMLElement>("#catalog")!.dataset.ids!),
);
const warn = (msg: string) => {
  document.querySelector("#warning")!.textContent = msg;
};
let locked = false;
function read() {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fresh() : parse(raw, catalog);
  } catch {
    locked = true;
    warn(
      "Storage unavailable or invalid. Progress is temporary. Enable site storage or reset saved data in Progress.",
    );
    return fresh();
  }
}
export const state = read();
export function save(next: Progress = state) {
  if (locked && next === state) return false;
  try {
    localStorage.setItem(key, JSON.stringify(next));
    locked = false;
    return true;
  } catch {
    warn("Could not save. Check site storage permissions and free space.");
    return false;
  }
}
