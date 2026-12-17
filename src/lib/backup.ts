import { state, catalog, save, track } from "./storage";
import { fresh, parse, type Progress } from "./study";
const input = document.querySelector<HTMLInputElement>("#import")!;
function replace(next: Progress, message: string) {
  if (confirm(message) && save(next)) location.reload();
}
input.onchange = async () => {
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 2097152) throw Error();
    replace(
      parse(await file.text(), catalog, true),
      "Replace this track’s progress and settings with this backup?",
    );
  } catch {
    document.querySelector("#error")!.textContent =
      "Invalid, incompatible or oversized file. Existing data unchanged.";
  }
  input.value = "";
};
document
  .querySelector("#reset")!
  .addEventListener("click", () =>
    replace(fresh(), "Erase this track’s progress and settings?"),
  );
document.querySelector("#export")!.addEventListener("click", () => {
  const a = document.createElement("a");
  a.download = track.toLowerCase() + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...state, track })], {
      type: "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
