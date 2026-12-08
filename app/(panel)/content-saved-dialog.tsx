"use client";

import { useState } from "react";
import { ResultDialog } from "./result-dialog";

export function ContentSavedDialog({ result, onClose }: {
  result: { ok?: boolean; warning?: string };
  onClose?: () => void;
}) {
  const [dismissed, setDismissed] = useState<typeof result | null>(null);
  const close = () => { if (dismissed === result) return; setDismissed(result); onClose?.(); };
  return <ResultDialog open={Boolean(result.ok && dismissed !== result)} title="Cambios guardados" onClose={close}
    footer={<button type="button" className="btn btn-primary btn-sm" onClick={close}>Entendido</button>}>
    {result.warning && <p className="bibliography-warning" role="alert">{result.warning}</p>}
    <p className="mt-3"><strong>Publica el grupo para actualizar OAM.</strong></p>
    <p className="mt-2">Ve al contenido del grupo, revisa los cambios y pulsa «Publicar». Guardar conserva el borrador; la publicación lo pone a disposición de tus alumnos.</p>
  </ResultDialog>;
}
