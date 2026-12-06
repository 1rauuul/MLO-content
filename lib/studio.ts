export type StudioTopic = {
  id: string;
  title: string;
  unitId: string;
  unitNumber: number;
  unitTitle: string;
};

export type StudioUnit = {
  id: string;
  title: string;
  number: number;
  courseId: string;
};

export type StudioGroup = {
  id: string;
  name: string;
  /** Curso propio del grupo, donde se guarda el contenido. */
  courseId: string | null;
  /** Curso que se muestra y cuyos subtemas se usan como destino. */
  sourceCourseId: string | null;
  courseTitle: string | null;
  /** El docente puede crear unidades y subtemas en el curso compartido. */
  canEditStructure: boolean;
  units: StudioUnit[];
  topics: StudioTopic[];
};

export type StudioContentType = "lesson" | "example" | "exercise" | "evaluation";

export type StudioQuestion = {
  id: string;
  sourceIds?: string[];
  type: import("./content/model").ActivityType;
  prompt: string;
  options: string[];
  answer: number;
  config: import("./content/model").ExerciseConfig;
  explanation: string;
  source: "bank" | "evaluation";
};

export type StudioExercise = Pick<import("./content/model").CoreExercise, "type" | "prompt" | "instructions" | "config" | "correct_order" | "explanation"> & { id: string; sourceIds?: string[] };
export type StudioResources = {
  questions: StudioQuestion[];
  exercises: StudioExercise[];
  error?: string;
};

/** Una pregunta reutilizada en varias evaluaciones sigue siendo una sola opción del banco. */
export function uniqueStudioQuestions(questions: StudioQuestion[]): StudioQuestion[] {
  const unique = new Map<string, StudioQuestion>();
  for (const q of questions) {
    const key = JSON.stringify([q.type, q.prompt, q.options, q.answer, q.config, q.explanation]);
    const existing = unique.get(key);
    if (existing) existing.sourceIds!.push(q.id);
    else unique.set(key, { ...q, sourceIds: [q.id] });
  }
  return [...unique.values()];
}

export function uniqueStudioExercises(exercises: StudioExercise[]): StudioExercise[] {
  const unique = new Map<string, StudioExercise>();
  for (const x of exercises) {
    const key = JSON.stringify([x.type, x.prompt, x.instructions, x.correct_order, x.config, x.explanation]);
    const existing = unique.get(key);
    if (existing) existing.sourceIds!.push(x.id);
    else unique.set(key, { ...x, sourceIds: [x.id] });
  }
  return [...unique.values()];
}
