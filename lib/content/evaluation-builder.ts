import { EVALUATION_EXERCISE_COUNT, EVALUATION_QUESTION_COUNT } from "./evaluation-policy";
import { parseQuestionInput } from "./validate";

export type QuestionInput = Extract<ReturnType<typeof parseQuestionInput>, { value: unknown }>["value"];
export type CompleteEvaluationInput = {
  title: string;
  description: string;
  questionIds: string[];
  questions: QuestionInput[];
  exerciseIds: string[];
  saveToBank: boolean;
};

export function parseCompleteEvaluation(raw: unknown): { value: CompleteEvaluationInput } | { error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "La evaluación tiene un formato inválido." };
  const data = raw as Record<string, unknown>;
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (title.length < 3) return { error: "Escribe un título de al menos 3 caracteres." };
  const questionIds = data.questionIds;
  const exerciseIds = data.exerciseIds;
  if (!Array.isArray(questionIds) || !Array.isArray(exerciseIds) ||
      questionIds.some((id) => typeof id !== "string" || !id) ||
      exerciseIds.some((id) => typeof id !== "string" || !id)) {
    return { error: "Revisa la selección de preguntas y ejercicios." };
  }
  if (new Set(questionIds).size !== questionIds.length || new Set(exerciseIds).size !== exerciseIds.length) {
    return { error: "No puedes repetir una pregunta o un ejercicio en la selección." };
  }
  if (!Array.isArray(data.questions)) return { error: "Las preguntas deben ser una lista." };
  if (questionIds.length + data.questions.length > EVALUATION_QUESTION_COUNT) {
    return { error: `Selecciona como máximo ${EVALUATION_QUESTION_COUNT} preguntas.` };
  }
  if (exerciseIds.length > EVALUATION_EXERCISE_COUNT) {
    return { error: `Selecciona como máximo ${EVALUATION_EXERCISE_COUNT} ejercicios.` };
  }
  const questions: QuestionInput[] = [];
  for (const [index, question] of data.questions.entries()) {
    const parsed = parseQuestionInput(question, { normalize: true, strict: true });
    if ("error" in parsed) return { error: `Pregunta ${index + 1}: ${parsed.error}` };
    questions.push(parsed.value);
  }
  if (questionIds.length + questions.length < EVALUATION_QUESTION_COUNT) {
    return { error: `Agrega al menos ${EVALUATION_QUESTION_COUNT} preguntas para construir la evaluación.` };
  }
  if (exerciseIds.length < EVALUATION_EXERCISE_COUNT) {
    return { error: `Selecciona al menos ${EVALUATION_EXERCISE_COUNT} ejercicios del subtema.` };
  }
  return { value: { title, description: typeof data.description === "string" ? data.description.trim() : "", questionIds, questions, exerciseIds, saveToBank: data.saveToBank === true } };
}
