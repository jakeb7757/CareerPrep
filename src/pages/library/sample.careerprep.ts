import { encode, validate } from "../../lib/pack";
import meta from "../../../examples/coordinator/track.json";
import questions from "../../../examples/coordinator/questions.json";
import flashcards from "../../../examples/coordinator/flashcards.json";
import labs from "../../../examples/coordinator/labs.json";
import reference from "../../../examples/coordinator/reference.json";
import {
  frontmatter,
  rawContent,
} from "../../../examples/coordinator/lessons/ownership.md";
export async function GET() {
  const p = validate({
    ...meta,
    id: "coordinator",
    version: 1,
    formatVersion: 1,
    questions,
    flashcards,
    labs,
    reference,
    lessons: [{ ...frontmatter, id: "ownership", body: rawContent() }],
  });
  return new Response(await encode(p));
}
