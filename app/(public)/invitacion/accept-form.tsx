"use client";

import Link from "next/link";
import {
  useActionState,
  useId,
  useState,
  type InputHTMLAttributes,
} from "react";

import { PasswordRequirements } from "@/app/(public)/password-requirements";
import { validatePassword } from "@/lib/password-policy";

import { acceptInvitation, type AcceptInvitationState } from "./actions";

function PasswordInput({
  label,
  ...props
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="field-label">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          className="field pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-controls={id}
          className="absolute inset-y-px right-px grid w-10 place-items-center rounded-r-[var(--radius-control)] text-ink-faint transition-colors hover:bg-surface-soft hover:text-ink"
        >
          {visible ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-4"
              aria-hidden="true"
            >
              <path d="M10.7 5.1A10.7 10.7 0 0 1 22 12a10.7 10.7 0 0 1-1.4 2.5" />
              <path d="M14.1 14.2a3 3 0 0 1-4.2-4.2" />
              <path d="M17.5 17.5A10.7 10.7 0 0 1 2 12a10.7 10.7 0 0 1 4.4-5.1" />
              <path d="m2 2 20 20" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-4"
              aria-hidden="true"
            >
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}

export function AcceptInvitationForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [state, action, pending] = useActionState<
    AcceptInvitationState,
    FormData
  >(acceptInvitation, {});
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const policy = validatePassword(password);
  const mismatch = confirm.length > 0 && password !== confirm;
  const canSubmit = policy.valid && password === confirm && confirm.length > 0;

  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <p className="text-xs text-ink-faint">Cuenta: {email}</p>

      <PasswordInput
        label="Contraseña"
        name="password"
        required
        minLength={8}
        maxLength={128}
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        aria-describedby="password-requirements"
      />
      <div id="password-requirements">
        <PasswordRequirements value={password} />
      </div>

      <PasswordInput
        label="Confirmar contraseña"
        name="confirm"
        required
        minLength={8}
        maxLength={128}
        autoComplete="new-password"
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
        aria-invalid={mismatch}
      />
      {mismatch && (
        <p className="form-error" role="alert">
          Las contraseñas no coinciden.
        </p>
      )}

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || !canSubmit}
        className="btn btn-primary"
      >
        {pending ? "Activando…" : "Crear contraseña y entrar"}
      </button>

      <p className="text-center text-xs text-ink-faint">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="link">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
