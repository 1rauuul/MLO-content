"use client";

import { useActionState } from "react";

import { createClass, type ClassResult } from "@/lib/actions/classes";
import { RequiredMark } from "@/app/(panel)/required-mark";

type CourseOption = { id: string; title: string };

export function CreateClassForm({
  courses,
  defaultCourseId,
}: {
  courses: CourseOption[];
  defaultCourseId?: string;
}) {
  const [state, action, pending] = useActionState<ClassResult, FormData>(createClass, {});

  return (
    <form action={action} className="card overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Nuevo grupo</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            El código de acceso se genera automáticamente.
          </p>
        </div>

        <button
          type="submit"
          disabled={pending || courses.length === 0}
          className="btn btn-primary shrink-0"
        >
          {pending ? "Creando…" : "Crear grupo"}
        </button>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <label className="field-label">
          <span>Nombre del grupo <RequiredMark /></span>
          <input
            name="name"
            required
            maxLength={80}
            placeholder="Ej. UX · Grupo A"
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "class-form-error" : undefined}
            className="field"
          />
        </label>

        <label className="field-label">
          <span>Curso asignado <RequiredMark /></span>
          <select
            name="courseId"
            required
            defaultValue={defaultCourseId ?? ""}
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "class-form-error" : undefined}
            className="field"
          >
            <option value="" disabled>
              Selecciona un curso
            </option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
          <span className="hint">El grupo usará este curso; podrás crearle contenido propio después.</span>
        </label>
      </div>

      {courses.length === 0 && (
        <p className="px-5 pb-5 text-sm text-ink-muted">
          Primero crea un curso para poder asignarlo a un grupo.
        </p>
      )}

      <p className="px-5 pb-5 text-xs text-ink-faint">* Campo obligatorio</p>

      {state.error && (
        <p id="class-form-error" className="form-error px-5 pb-5" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
