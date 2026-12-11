import { useId, type ReactNode } from "react";

/**
 * Label, control, hint and error in one place. The error sits directly under the input
 * and is linked with aria-describedby so screen readers read it with the field.
 */
export function Field({
  label,
  error,
  hint,
  counter,
  children,
  className = "",
}: {
  label: string;
  error?: string | null;
  hint?: string;
  counter?: { value: number; max: number };
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
  }) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [error ? errorId : null, hint && !error ? hintId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {counter && (
          <span
            className={`text-xs tabular-nums ${counter.value > counter.max ? "text-red-600" : "text-muted"}`}
          >
            {counter.value}/{counter.max}
          </span>
        )}
      </div>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function controlClass(invalid: boolean, extra = "") {
  return `control ${invalid ? "control-invalid" : ""} ${extra}`;
}

/** Error that is not tied to one input, shown above the form's buttons. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
      {message}
    </p>
  );
}
