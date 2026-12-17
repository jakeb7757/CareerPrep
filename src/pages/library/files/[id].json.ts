import { courses } from "../../../lib/course";
import type { APIRoute } from "astro";
import { readdirSync, readFileSync, existsSync } from "node:fs";
export const getStaticPaths = () =>
  courses.map((c) => ({ params: { id: c.id }, props: { c } }));
export const GET: APIRoute = ({ props }) => {
  const c = props.c as (typeof courses)[number];
  const folder = "public/resources/" + c.id;
  const assets = existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter(
          (f) =>
            f.isFile() && /^[a-z0-9][a-z0-9_-]{0,79}\.(txt|csv)$/.test(f.name),
        )
        .map((f) => ({
          name: f.name,
          text: readFileSync(folder + "/" + f.name, "utf8"),
        }))
    : [];
  return Response.json({
    formatVersion: 1,
    id: c.id,
    version: 1,
    name: c.name,
    description: c.description,
    modules: c.modules.map(({ order, ...m }) => m),
    benchmarkLessons: c.cases,
    lessons: c.lessons.map(({ id, data, body }) => ({ id, ...data, body })),
    questions: c.questions.map(({ data: { moduleId, ...q } }) => q),
    flashcards: c.cards.map(({ data: { moduleId, ...card } }) => card),
    labs: c.labs.map(({ data: { moduleId, ...l } }) => l),
    reference: c.reference,
    assets,
  });
};
