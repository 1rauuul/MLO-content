"use client";

import { useActionState, useEffect, useRef } from "react";

import { createTopic, type ActionResult } from "@/lib/actions/content";

export function CreateTopicForm({
  courseId,
  unitId,
  onCreated,
}: {
  courseId: string;
  unitId: string;
  onCreated?: () => void;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(createTopic, {});
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = `topic-form-error-${unitId}`;

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    formRef.current?.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
    onCreated?.();
  }, [state, onCreated]);

  return (
    <form
      ref={formRef}
      action={action}
      className="mt-4 grid w-full max-w-3xl gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_auto] sm:items-end"
    >
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="unitId" value={unitId} />
      <input
        name="title"
        required
        placeholder="Título del subtema *"
        aria-label="Título del subtema (obligatorio)"
        aria-invalid={Boolean(state.error)}
        aria-describedby={state.error ? errorId : undefined}
        className="field min-w-0"
      />
      <input
        name="summary"
        placeholder="Resumen (opcional)"
        aria-label="Resumen del subtema"
        className="field min-w-0"
      />
      <button
        type="submit"
        disabled={pending}
        className="btn btn-primary btn-sm w-full shadow-[var(--shadow-card)] sm:w-auto"
      >
        {pending ? "Creando…" : "Crear subtema"}
      </button>
      {state.error && (
        <p id={errorId} className="form-error w-full" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <div
          className="w-full rounded-lg border border-positive/30 bg-positive/5 px-3 py-2 text-sm text-positive"
          role="status"
          aria-live="polite"
        >
          <strong className="font-semibold">Subtema creado.</strong> Ya puedes agregar
          contenido.
        </div>
      )}
    </form>
  );
}
