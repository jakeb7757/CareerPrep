import { state, save } from "./storage";
import { due, type Rating } from "./study";
const get = (s: string) => document.getElementById(s)!;
const cards: { id: string; data: { front: string; back: string } }[] =
  JSON.parse(get("deck").dataset.cards!);
const date = (id: string) =>
  state.reviewRecords.find((r) => r.cardId === id)?.dueAt ?? 0;
const back = get("back"),
  front = get("front"),
  ahead = get("ahead"),
  reveal = get("reveal");
let current = "";
function show(early = false) {
  const now = Date.now();
  const sorted = cards.sort(
    (a, b) => (date(a.id) || now) - (date(b.id) || now),
  );
  const ready = sorted.filter((c) => date(c.id) <= Date.now());
  const card = sorted[0];
  current = card.id;
  const waiting = !ready.length && !early;
  back.hidden = true;
  reveal.hidden = waiting;
  ahead.hidden = !waiting;
  get("queue").textContent = early
    ? "Review ahead"
    : ready.length + " due or new";
  front.textContent = waiting
    ? "Next review · " + new Date(date(current)).toLocaleString()
    : card.data.front;
  back.querySelector("p")!.textContent = card.data.back;
}
ahead.onclick = () => show(true);
reveal.onclick = () => {
  back.hidden = false;
  reveal.hidden = true;
  back.querySelector("button")!.focus();
};
document.querySelectorAll<HTMLButtonElement>("[data-rating]").forEach(
  (b) =>
    (b.onclick = () => {
      const rating = b.dataset.rating as Rating;
      state.reviewRecords = state.reviewRecords.filter(
        (r) => r.cardId !== current,
      );
      state.reviewRecords.push({
        cardId: current,
        rating,
        dueAt: due(rating, Date.now()),
      });
      save();
      show();
      front.focus();
    }),
);
show();
