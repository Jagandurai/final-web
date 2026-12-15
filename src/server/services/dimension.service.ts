import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";
import { readSettings, saveSettings } from "./settings.service";

/**
 * A newly mapped dimension gets a question, so approved answers reach customers without extra steps.
 * With no questions configured the assistant already asks about everything, so nothing is added.
 * `onlyFor` is a service answer the question is limited to.
 */
export async function ensureQuestion(dimension: string, text = "", onlyFor = "") {
  // The unsaved defaults hold one blank entry, which is not a question.
  const questions = (await readSettings()).assistant.questions.filter((q) => q.dimension);
  if (!dimension || !questions.length || questions.some((q) => q.dimension === dimension)) return;
  const conditional = onlyFor && dimension !== "service";
  await saveSettings({
    assistant: {
      questions: [
        ...questions,
        {
          dimension,
          text: text || SUGGESTED_DIMENSIONS.find((s) => s.dimension === dimension)?.question || "",
          optional: true,
          multiple: dimension === "service",
          enabled: true,
          showIfDimension: conditional ? "service" : "",
          showIfValue: conditional ? onlyFor : "",
          options: [],
        },
      ],
    },
  });
}
