"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/app/(panel)/confirm-dialog";
import { deleteUnit } from "@/lib/actions/content";

export function DeleteUnitButton({
  courseId,
  unitId,
  unitTitle,
  topicCount,
}: {
  courseId: string;
  unitId: string;
  unitTitle: string;
  topicCount: number;
}) {
  const [open, setOpen] = useState(false);
  const content =
    topicCount === 0
      ? "La unidad no tiene subtemas."
      : `Se eliminarán también ${topicCount} ${
          topicCount === 1 ? "subtema" : "subtemas"
        } y todo su contenido.`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-danger btn-sm"
      >
        Eliminar
      </button>
      {open && (
        <ConfirmDialog
          open
          title="Eliminar unidad"
          description={`¿Eliminar «${unitTitle}»? ${content} Esta acción no se puede deshacer.`}
          action={deleteUnit}
          hiddenFields={{ courseId, unitId }}
          confirmLabel="Eliminar unidad"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
