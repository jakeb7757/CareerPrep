import { z } from "astro/zod";
const text = z.string().trim().min(1);
export const slug = z
  .string()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lowercase letters, digits and single hyphens",
  );
const list = z.array(text).min(1);
const minutes = z.number().int().positive();
const numbered = { id: slug, title: text };
const linked = { id: slug, lessonId: slug };
export const metadata = z.strictObject({
  name: text,
  description: text,
  modules: z
    .array(
      z.strictObject({
        ...numbered,
        description: text,
        jobResponsibilities: list,
      }),
    )
    .min(1),
  benchmarkLessons: z.array(slug).min(1),
});
export const lesson = z.object({
  moduleId: slug,
  title: text,
  objectives: list,
  order: minutes,
  estimatedMinutes: minutes,
  sources: z
    .array(
      z.strictObject({
        title: text,
        href: z.url({ protocol: /^https?$/ }),
        verified: z.iso.date(),
      }),
    )
    .min(1),
});
const question = { ...linked, prompt: text };
export const questions = z
  .array(
    z.union([
      z.strictObject({
        ...question,
        type: z.literal("scenario"),
        modelAnswer: text,
        rubric: list,
        error: text,
        follow: text,
      }),
      z
        .strictObject({
          ...question,
          type: z.enum(["single", "multiple"]),
          options: z
            .array(z.strictObject({ id: slug, text, reason: text }))
            .min(2),
          correctOptionIds: z.array(slug).min(1),
        })
        .refine((q) => {
          const ids = new Set(q.options.map((o) => o.id)),
            keys = new Set(q.correctOptionIds);
          return (
            ids.size === q.options.length &&
            keys.size === q.correctOptionIds.length &&
            q.correctOptionIds.every((k) => ids.has(k)) &&
            (q.type === "single" ? keys.size === 1 : keys.size > 1)
          );
        }, "Check option IDs and exact answer set"),
    ]),
  )
  .min(1);
export type Question = z.infer<typeof questions>[number];
export const cards = z
  .array(z.strictObject({ ...linked, front: text, back: text }))
  .min(1);
export const labs = z
  .array(
    z.strictObject({
      ...numbered,
      prerequisites: slug,
      estimatedMinutes: minutes,
      objective: text,
      safetyNotes: text,
      evidence: text,
      prompts: list,
      hints: list,
      solution: text,
      reflection: text,
      cleanup: text,
    }),
  )
  .min(1);
export const reference = z
  .array(z.strictObject({ title: text, body: text }))
  .min(1);
export function unique(ids: string[], where: string) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw Error(where + " · duplicate ID " + id);
    seen.add(id);
  }
}
