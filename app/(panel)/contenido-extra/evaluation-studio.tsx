"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  createCompleteEvaluation,
  loadStudioResources,
  saveBankQuestion,
  type BankResult,
} from "@/lib/actions/question-bank";
import { hasQuestionContent, type QuestionInput } from "@/lib/content/evaluation-builder";
import { EVALUATION_EXERCISE_COUNT, EVALUATION_QUESTION_COUNT } from "@/lib/content/evaluation-policy";
import { parseQuestionInput } from "@/lib/content/validate";
import type { StudioResources } from "@/lib/studio";
import { Field } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { ContentTypeIcon } from "./content-icons";
import {
  EditorSections,
  PublicationSummary,
  SectionHeading,
  StudioFooter,
  StudioIcon,
  useEditorSection,
} from "./editor-shell";
import {
  emptyQuestion,
  QuestionFields,
  QUESTION_LABELS,
  type QuestionDraft,
} from "./question-fields";
import type { EvaluationDraft } from "./mlo-preview";

type Scope = { courseId: string; topicId: string; classIds: string[]; destination: string };
type FormProps = Scope & {
  resources: StudioResources;
  loading: boolean;
  active: boolean;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onPendingChange: (pending: boolean) => void;
  onDraftChange: (draft: EvaluationDraft) => void;
};

function ScopeFields({ courseId, topicId, classIds }: Scope) {
  return (
    <>
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="topicId" value={topicId} />
      {classIds.map((id) => (
        <input key={id} type="hidden" name="classIds" value={id} />
      ))}
    </>
  );
}

function BankQuestionForm(props: FormProps) {
  const { active, onDirtyChange, onDraftChange, onPendingChange, onSaved } = props;
  const [draft, setDraft] = useState(emptyQuestion);
  const [section, setSection] = useEditorSection("question");
  const [state, action, pending] = useActionState<BankResult, FormData>(saveBankQuestion, {});
  const [error, setError] = useState<string | null>(null);
  const dirty = hasQuestionContent(draft);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (active) {
      onDraftChange({
        title: "Banco de preguntas",
        description: "Pregunta reutilizable del subtema",
        mode: "bank",
        question: draft,
        questions: [],
        exercises: [],
      });
    }
  }, [draft, active, onDraftChange]);
  useEffect(() => {
    if (active) onPendingChange(pending);
  }, [pending, active, onPendingChange]);
  useEffect(() => {
    if (state.ok) onSaved();
  }, [state.ok, onSaved]);

  const discard = () => {
    if (hasQuestionContent(draft) && !window.confirm("¿Descartar esta pregunta?")) return;
    setDraft(emptyQuestion());
    setError(null);
    setSection("question");
  };

  return (
    <form
      action={action}
      noValidate
      onSubmit={(event) => {
        const result = parseQuestionInput(draft, { normalize: true, strict: true });
        if ("error" in result) {
          event.preventDefault();
          setError(result.error);
          setSection("question");
        }
      }}
    >
      <ScopeFields {...props} />
      <input type="hidden" name="data" value={JSON.stringify(draft)} />
      <div className="studio-editor-top">
        <span className="studio-type-icon studio-type-evaluation">
          <ContentTypeIcon type="evaluation" />
        </span>
        <div>
          <h2>Agregar al banco</h2>
          <p>Guarda preguntas sin crear una evaluación</p>
        </div>
        <div className="studio-editor-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={discard}>
            Descartar pregunta
          </button>
        </div>
      </div>
      <fieldset disabled={pending} className="min-w-0">
        <EditorSections
          section={section}
          onSectionChange={setSection}
          sections={[
            {
              id: "question",
              label: "Nueva pregunta",
              content: (
                <>
                  <SectionHeading title="Prepara una pregunta">
                    Podrás reutilizarla al construir evaluaciones de este subtema. El banco no
                    tiene mínimo; puedes guardar una sola pregunta.
                  </SectionHeading>
                  <QuestionFields
                    draft={draft}
                    onChange={(value) => {
                      setDraft(value);
                      setError(null);
                    }}
                  />
                </>
              ),
            },
            {
              id: "bank",
              label: `Banco (${props.resources.questions.length})`,
              content: (
                <>
                  <SectionHeading title="Preguntas disponibles">
                    Incluye tus preguntas guardadas y las de las evaluaciones accesibles del
                    subtema.
                  </SectionHeading>
                  {props.loading ? (
                    <p className="hint" role="status">
                      Cargando preguntas…
                    </p>
                  ) : props.resources.questions.length === 0 ? (
                    <p className="studio-empty">
                      Todavía no hay preguntas. Guarda la primera desde Nueva pregunta.
                    </p>
                  ) : (
                    <ul className="studio-bank-list">
                      {props.resources.questions.map((question) => (
                        <li key={question.id}>
                          <span className="badge badge-neutral">
                            {QUESTION_LABELS[question.type]}
                          </span>
                          <p>{question.prompt}</p>
                          <small>
                            {question.source === "bank" ? "En tu banco" : "De una evaluación"}
                          </small>
                          <button
                            type="button"
                            className="studio-text-button"
                            onClick={() =>
                              onDraftChange({
                                title: "Banco de preguntas",
                                description: "",
                                mode: "bank",
                                question,
                                questions: [],
                                exercises: [],
                              })
                            }
                          >
                            Vista previa
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ),
            },
            {
              id: "destination",
              label: "Destino",
              content: (
                <>
                  <SectionHeading title="Banco del subtema">
                    Esta pregunta se guarda para reutilizarla. No crea una evaluación ni se
                    publica por separado.
                  </SectionHeading>
                  <div className="studio-review">
                    <h3>Subtema</h3>
                    <p>{props.destination}</p>
                    <p className="hint mt-3">
                      Tus preguntas estarán disponibles cuando prepares otra evaluación del mismo
                      subtema.
                    </p>
                  </div>
                </>
              ),
            },
          ]}
        />
      </fieldset>
      {(error || state.error) && (
        <p className="studio-form-error" role="alert">
          {error || state.error}
        </p>
      )}
      <StudioFooter
        pending={pending}
        label="Guardar pregunta en el banco"
        destination={props.destination}
        onReview={() => setSection("destination")}
        status="Solo banco · No se publica"
      />
    </form>
  );
}

function CompleteEvaluationForm(props: FormProps) {
  const { active, onDirtyChange, onDraftChange, onPendingChange, onSaved } = props;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [exerciseIds, setExerciseIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionInput[]>([]);
  const [question, setQuestion] = useState<QuestionDraft>(emptyQuestion);
  const [adding, setAdding] = useState(false);
  const [saveToBank, setSaveToBank] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useEditorSection("details");
  const [state, action, pending] = useActionState<BankResult, FormData>(
    createCompleteEvaluation,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const inlineErrorRef = useRef<HTMLParagraphElement>(null);
  const allowSubmitRef = useRef(false);

  const selectedQuestions = useMemo(
    () => [
      ...questionIds.flatMap((id) => {
        const found = props.resources.questions.find(
          (candidate) => candidate.id === id || candidate.sourceIds?.includes(id),
        );
        return found ? [found] : [];
      }),
      ...questions,
    ],
    [questionIds, questions, props.resources.questions],
  );
  const selectedExercises = useMemo(
    () =>
      props.resources.exercises.filter((exercise) =>
        exerciseIds.some((id) => exercise.id === id || exercise.sourceIds?.includes(id)),
      ),
    [exerciseIds, props.resources.exercises],
  );
  const unfinishedQuestion = hasQuestionContent(question);
  const dirty = Boolean(
    title ||
      description ||
      questionIds.length ||
      questions.length ||
      exerciseIds.length ||
      unfinishedQuestion,
  );

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (active) {
      onDraftChange({
        title,
        description,
        questions: selectedQuestions,
        exercises: selectedExercises,
        question: adding ? question : null,
        mode: "evaluation",
      });
    }
  }, [
    title,
    description,
    selectedQuestions,
    selectedExercises,
    adding,
    question,
    active,
    onDraftChange,
  ]);
  useEffect(() => {
    if (active) onPendingChange(pending);
  }, [pending, active, onPendingChange]);
  useEffect(() => {
    if (state.ok) onSaved();
  }, [state.ok, onSaved]);
  useEffect(() => {
    if (!error || !adding) return;
    inlineErrorRef.current?.scrollIntoView({ block: "nearest" });
    inlineErrorRef.current?.focus();
  }, [error, adding]);

  const questionCount = questionIds.length + questions.length;
  const questionsFull = questionCount >= EVALUATION_QUESTION_COUNT;
  const exercisesFull = exerciseIds.length >= EVALUATION_EXERCISE_COUNT;
  const ready =
    questionCount === EVALUATION_QUESTION_COUNT &&
    exerciseIds.length === EVALUATION_EXERCISE_COUNT &&
    title.trim().length >= 3;

  const addQuestion = () => {
    if (questionsFull) {
      setError(`La evaluación solo admite ${EVALUATION_QUESTION_COUNT} preguntas.`);
      return;
    }
    const parsed = parseQuestionInput(question, { normalize: true, strict: true });
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setQuestions((current) => [...current, parsed.value]);
    setQuestion(emptyQuestion());
    setAdding(false);
    setError(null);
  };

  const discardQuestion = () => {
    if (
      hasQuestionContent(question) &&
      !window.confirm("¿Descartar la pregunta que estás editando?")
    ) {
      return;
    }
    setQuestion(emptyQuestion());
    setAdding(false);
    setError(null);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    if (allowSubmitRef.current) {
      allowSubmitRef.current = false;
      return;
    }
    if (!unfinishedQuestion) return;

    event.preventDefault();
    if (
      !window.confirm(
        "Hay una pregunta sin agregar. ¿Descartarla y guardar la evaluación?",
      )
    ) {
      setSection("questions");
      setAdding(true);
      return;
    }
    setQuestion(emptyQuestion());
    setAdding(false);
    setError(null);
    allowSubmitRef.current = true;
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  return (
    <form ref={formRef} action={action} noValidate onSubmit={submit}>
      <ScopeFields {...props} />
      <input
        type="hidden"
        name="data"
        value={JSON.stringify({
          title,
          description,
          questionIds,
          questions,
          exerciseIds,
          saveToBank,
        })}
      />
      <div className="studio-editor-top">
        <span className="studio-type-icon studio-type-evaluation">
          <ContentTypeIcon type="evaluation" />
        </span>
        <div>
          <h2>Construir evaluación</h2>
          <p>Preguntas, ejercicios y revisión en el mismo editor</p>
        </div>
      </div>
      <fieldset disabled={pending} className="min-w-0">
        <EditorSections
          section={section}
          onSectionChange={setSection}
          sections={[
            {
              id: "details",
              label: "Datos generales",
              content: (
                <>
                  <SectionHeading title="Define la evaluación">
                    La evaluación se guarda con exactamente 10 preguntas y 5 ejercicios (
                    {EVALUATION_QUESTION_COUNT + EVALUATION_EXERCISE_COUNT} reactivos). El banco
                    de preguntas no tiene mínimo.
                  </SectionHeading>
                  <div className="space-y-5">
                    <Field label="Título de la evaluación" required>
                      <input
                        className="field"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="El aprendizaje que vas a evaluar"
                      />
                    </Field>
                    <Field label="Descripción" hint="Opcional; se muestra antes de comenzar.">
                      <textarea
                        rows={4}
                        className="field"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                      />
                    </Field>
                    <div className="studio-composition">
                      <span>
                        <strong>{questionCount}</strong> preguntas seleccionadas{" "}
                        <small>{EVALUATION_QUESTION_COUNT} requeridas</small>
                      </span>
                      <span>
                        <strong>{exerciseIds.length}</strong> ejercicios seleccionados{" "}
                        <small>{EVALUATION_EXERCISE_COUNT} requeridos</small>
                      </span>
                    </div>
                    <button
                      type="button"
                      className="studio-text-button"
                      onClick={() => setSection("questions")}
                    >
                      Seleccionar o crear preguntas <StudioIcon name="arrow" />
                    </button>
                  </div>
                </>
              ),
            },
            {
              id: "questions",
              label: `Preguntas (${questionCount})`,
              content: (
                <>
                  <SectionHeading title="Elige o crea las preguntas">
                    Selecciona exactamente {EVALUATION_QUESTION_COUNT}. Puedes combinar preguntas
                    del banco con preguntas nuevas.
                  </SectionHeading>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <span className="studio-selection-count">
                      {questionCount} de {EVALUATION_QUESTION_COUNT} seleccionadas
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={questionsFull && !adding}
                      onClick={() => setAdding((value) => !value)}
                    >
                      <StudioIcon name="plus" />
                      {adding ? "Ocultar editor" : "Crear pregunta"}
                    </button>
                  </div>
                  {adding && (
                    <div className="studio-inline-question">
                      <QuestionFields
                        draft={question}
                        onChange={(value) => {
                          setQuestion(value);
                          setError(null);
                        }}
                      />
                      {error && (
                        <p
                          ref={inlineErrorRef}
                          id="evaluation-inline-error"
                          className="studio-form-error mt-4"
                          role="alert"
                          aria-live="polite"
                          tabIndex={-1}
                        >
                          {error}
                        </p>
                      )}
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={questionsFull}
                          onClick={addQuestion}
                        >
                          Agregar a la evaluación
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={discardQuestion}
                        >
                          Descartar pregunta
                        </button>
                      </div>
                    </div>
                  )}
                  {questions.length > 0 && (
                    <div className="mb-5">
                      <h3 className="studio-field-heading mb-3">
                        Preguntas nuevas ({questions.length})
                      </h3>
                      <ul className="studio-bank-list">
                        {questions.map((item, index) => (
                          <li key={index}>
                            <span className="badge badge-neutral">
                              {QUESTION_LABELS[item.type]}
                            </span>
                            <p>{item.prompt}</p>
                            <button
                              type="button"
                              className="studio-icon-button"
                              aria-label={`Quitar pregunta nueva ${index + 1}`}
                              onClick={() =>
                                setQuestions((current) =>
                                  current.filter((_, position) => position !== index),
                                )
                              }
                            >
                              <StudioIcon name="close" />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <label className="studio-check-option mt-4">
                        <input
                          type="checkbox"
                          checked={saveToBank}
                          onChange={(event) => setSaveToBank(event.target.checked)}
                        />
                        <span>Guardar también las nuevas preguntas en el banco</span>
                      </label>
                    </div>
                  )}
                  <Field label="Buscar en el banco">
                    <input
                      type="search"
                      className="field"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Busca por el enunciado"
                    />
                  </Field>
                  {props.loading ? (
                    <p className="hint mt-4" role="status">
                      Cargando banco…
                    </p>
                  ) : props.resources.questions.length === 0 ? (
                    <p className="studio-empty">
                      Todavía no hay preguntas disponibles. Crea preguntas aquí o agrégalas primero
                      al banco.
                    </p>
                  ) : (
                    <div className="studio-selection-list mt-4">
                      {props.resources.questions
                        .filter((item) =>
                          item.prompt.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
                        )
                        .map((item) => (
                          <label key={item.id} className="studio-select-row">
                            <input
                              type="checkbox"
                              checked={questionIds.some(
                                (id) => item.id === id || item.sourceIds?.includes(id),
                              )}
                              disabled={
                                !questionIds.some(
                                  (id) => item.id === id || item.sourceIds?.includes(id),
                                ) && questionsFull
                              }
                              onChange={(event) => {
                                const checked = event.target.checked;
                                if (checked && questionsFull) return;
                                setQuestionIds((ids) => [
                                  ...ids.filter(
                                    (id) => id !== item.id && !item.sourceIds?.includes(id),
                                  ),
                                  ...(checked ? [item.id] : []),
                                ]);
                              }}
                            />
                            <span>
                              <strong>{item.prompt}</strong>
                              <small>
                                {QUESTION_LABELS[item.type]} ·{" "}
                                {item.source === "bank" ? "Tu banco" : "De una evaluación"}
                              </small>
                            </span>
                          </label>
                        ))}
                    </div>
                  )}
                </>
              ),
            },
            {
              id: "exercises",
              label: `Ejercicios (${exerciseIds.length})`,
              content: (
                <>
                  <SectionHeading title="Selecciona los ejercicios">
                    Elige exactamente {EVALUATION_EXERCISE_COUNT} actividades del subtema. OAM las
                    usará todas en cada intento.
                  </SectionHeading>
                  <p className="studio-selection-count mb-4">
                    {exerciseIds.length} de {EVALUATION_EXERCISE_COUNT} seleccionados
                  </p>
                  {props.loading ? (
                    <p className="hint" role="status">
                      Cargando ejercicios…
                    </p>
                  ) : props.resources.exercises.length === 0 ? (
                    <p className="studio-empty">
                      Este subtema todavía no tiene ejercicios. Puedes crearlos en la pestaña
                      Ejercicio y volver; tu evaluación se conservará.
                    </p>
                  ) : (
                    <div className="studio-selection-list">
                      {props.resources.exercises.map((exercise) => (
                        <label key={exercise.id} className="studio-select-row">
                          <input
                            type="checkbox"
                            checked={exerciseIds.some(
                              (id) => exercise.id === id || exercise.sourceIds?.includes(id),
                            )}
                            disabled={
                              !exerciseIds.some(
                                (id) => exercise.id === id || exercise.sourceIds?.includes(id),
                              ) && exercisesFull
                            }
                            onChange={(event) => {
                              const checked = event.target.checked;
                              if (checked && exercisesFull) return;
                              setExerciseIds((ids) => [
                                ...ids.filter(
                                  (id) =>
                                    id !== exercise.id && !exercise.sourceIds?.includes(id),
                                ),
                                ...(checked ? [exercise.id] : []),
                              ]);
                            }}
                          />
                          <span>
                            <strong>{exercise.prompt}</strong>
                            <small>
                              {exercise.type in QUESTION_LABELS
                                ? QUESTION_LABELS[exercise.type as keyof typeof QUESTION_LABELS]
                                : exercise.type}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </>
              ),
            },
            {
              id: "publication",
              label: "Revisión y destino",
              content: (
                <PublicationSummary destination={props.destination}>
                  <dl className="studio-review-list">
                    <div>
                      <dt>Título</dt>
                      <dd>{title || "Pendiente"}</dd>
                    </div>
                    <div>
                      <dt>Preguntas</dt>
                      <dd>
                        {questionCount} de {EVALUATION_QUESTION_COUNT} seleccionadas
                      </dd>
                    </div>
                    <div>
                      <dt>Ejercicios</dt>
                      <dd>
                        {exerciseIds.length} de {EVALUATION_EXERCISE_COUNT} seleccionados
                      </dd>
                    </div>
                  </dl>
                  <p className="hint mt-4">
                    {ready
                      ? "La evaluación está completa para guardar. Después podrás publicarla."
                      : "Completa los datos, las preguntas y los ejercicios para guardar la evaluación completa."}
                  </p>
                </PublicationSummary>
              ),
            },
          ]}
        />
      </fieldset>
      {(state.error || (error && !adding)) && (
        <p className="studio-form-error" role="alert">
          {state.error ?? error}
        </p>
      )}
      <StudioFooter
        pending={pending}
        label="Guardar evaluación completa"
        destination={props.destination}
        onReview={() => setSection("publication")}
        status={
          ready
            ? "Lista para guardar · Sin publicar"
            : `${questionCount}/${EVALUATION_QUESTION_COUNT} preguntas · ${exerciseIds.length}/${EVALUATION_EXERCISE_COUNT} ejercicios`
        }
        disabled={props.loading}
      />
    </form>
  );
}

export function EvaluationStudio(
  props: Scope & {
    active: boolean;
    onDraftChange: (draft: EvaluationDraft) => void;
    onSaved: () => void;
    onBankSaved: () => void;
    onDirtyChange: (dirty: boolean) => void;
    onPendingChange: (pending: boolean) => void;
  },
) {
  const {
    active,
    onDirtyChange,
    onSaved,
    onBankSaved,
    onPendingChange,
    courseId,
    topicId,
  } = props;
  const [mode, setMode] = useState<"evaluation" | "bank">("evaluation");
  const [resources, setResources] = useState<StudioResources>({ questions: [], exercises: [] });
  const [loading, startTransition] = useTransition();
  const [refresh, setRefresh] = useState(0);
  const [bankVersion, setBankVersion] = useState(0);
  const [completeVersion, setCompleteVersion] = useState(0);
  const [formPending, setFormPending] = useState(false);
  const [dirty, setDirty] = useState({ evaluation: false, bank: false });
  const classKey = JSON.stringify(props.classIds);

  useEffect(() => {
    if (!active) return;
    let current = true;
    const form = new FormData();
    form.set("courseId", courseId);
    form.set("topicId", topicId);
    for (const id of JSON.parse(classKey) as string[]) form.append("classIds", id);
    startTransition(async () => {
      try {
        const data = await loadStudioResources(form);
        if (current) setResources(data);
      } catch {
        if (current) {
          setResources({
            questions: [],
            exercises: [],
            error: "No se pudo cargar el banco. Inténtalo de nuevo.",
          });
        }
      }
    });
    return () => {
      current = false;
    };
  }, [active, courseId, topicId, classKey, refresh]);

  useEffect(() => onDirtyChange(dirty.evaluation || dirty.bank), [dirty, onDirtyChange]);
  const bankDirty = useCallback(
    (value: boolean) => setDirty((current) => ({ ...current, bank: value })),
    [],
  );
  const evaluationDirty = useCallback(
    (value: boolean) => setDirty((current) => ({ ...current, evaluation: value })),
    [],
  );
  const bankSaved = useCallback(() => {
    setBankVersion((value) => value + 1);
    setRefresh((value) => value + 1);
    onBankSaved();
  }, [onBankSaved]);
  const completeSaved = useCallback(() => {
    setCompleteVersion((value) => value + 1);
    setRefresh((value) => value + 1);
    onSaved();
  }, [onSaved]);
  const pendingChanged = useCallback(
    (pending: boolean) => {
      setFormPending(pending);
      onPendingChange(pending);
    },
    [onPendingChange],
  );

  return (
    <>
      <div className="studio-evaluation-modes" aria-label="Qué quieres preparar">
        <button
          type="button"
          aria-pressed={mode === "evaluation"}
          onClick={() => setMode("evaluation")}
          disabled={loading || formPending}
        >
          Construir evaluación completa
        </button>
        <button
          type="button"
          aria-pressed={mode === "bank"}
          onClick={() => setMode("bank")}
          disabled={loading || formPending}
        >
          Solo agregar preguntas al banco
        </button>
      </div>
      {resources.error && (
        <div className="studio-resource-error" role="alert">
          <p>{resources.error}</p>
          <button
            type="button"
            className="studio-text-button"
            onClick={() => setRefresh((value) => value + 1)}
            disabled={loading}
          >
            Volver a cargar
          </button>
        </div>
      )}
      <div hidden={mode !== "evaluation"}>
        <CompleteEvaluationForm
          key={completeVersion}
          {...props}
          onPendingChange={pendingChanged}
          onSaved={completeSaved}
          active={active && mode === "evaluation"}
          resources={resources}
          loading={loading}
          onDirtyChange={evaluationDirty}
        />
      </div>
      <div hidden={mode !== "bank"}>
        <BankQuestionForm
          key={bankVersion}
          {...props}
          onPendingChange={pendingChanged}
          active={active && mode === "bank"}
          resources={resources}
          loading={loading}
          onDirtyChange={bankDirty}
          onSaved={bankSaved}
        />
      </div>
    </>
  );
}
