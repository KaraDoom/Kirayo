"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef } from "react";
import type { FormState } from "@/lib/actions";

const FormContext = createContext<{ errors: Record<string, string>; pending: boolean }>({ errors: {}, pending: false });

type FormProps = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  /** Asks before leaving the page with unsaved changes. */
  warnOnLeave?: boolean;
  /** Shown in a confirmation before sending. */
  confirm?: string;
};

export function Form({ action, children, className, warnOnLeave, confirm }: FormProps) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  const unsaved = useRef(false);

  useEffect(() => {
    if (state.success) unsaved.current = false;
    if (state.errors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  useEffect(() => {
    if (!warnOnLeave) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [warnOnLeave]);

  return (
    <FormContext value={{ errors: state.errors ?? {}, pending }}>
      <form
        ref={form}
        action={dispatch}
        noValidate
        className={className}
        onChange={() => (unsaved.current = true)}
        onSubmit={(event) => {
          // Sent by hand because React clears a form after its action, even when it failed.
          event.preventDefault();
          if (confirm && !window.confirm(confirm)) return;
          const data = new FormData(event.currentTarget);
          startTransition(() => dispatch(data));
        }}
      >
        {children}
        <div aria-live="polite">
          {state.errors && Object.keys(state.errors).length > 1 && (
            <Notice tone="error">Some answers need fixing. They are marked above.</Notice>
          )}
          {state.error && <Notice tone="error">{state.error}</Notice>}
          {state.success && <Notice tone="success">{state.success}</Notice>}
        </div>
      </form>
    </FormContext>
  );
}

function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  const colours = tone === "error" ? "bg-error-soft text-error" : "bg-accent-soft text-accent-soft-ink";
  return <p className={`mt-4 rounded-control px-4 py-3 font-semibold ${colours}`}>{children}</p>;
}

export function SubmitButton({ children, busy, className = "btn btn-primary" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useContext(FormContext);
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? busy : children}
    </button>
  );
}

export function FieldError({ name }: { name: string }) {
  const { errors } = useContext(FormContext);
  return errors[name] ? (
    <p id={`${name}-error`} className="mt-1.5 text-sm font-semibold text-error">
      {errors[name]}
    </p>
  ) : null;
}

type FieldProps = { name: string; label: string; hint?: string; className?: string };

function useField(name: string, hint?: string) {
  const id = useId();
  const { errors } = useContext(FormContext);
  const describedBy = [hint && `${id}-hint`, errors[name] && `${name}-error`].filter(Boolean).join(" ");
  return { id, attributes: { id, name, "aria-invalid": errors[name] ? true : undefined, "aria-describedby": describedBy || undefined } };
}

function Label({ id, label, hint }: { id: string; label: string; hint?: string }) {
  return (
    <div className="mb-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextField({ name, label, hint, className, ...input }: FieldProps & Omit<React.ComponentProps<"input">, "name">) {
  const { id, attributes } = useField(name, hint);
  return (
    <div className={className}>
      <Label id={id} label={label} hint={hint} />
      <input type="text" className="input" {...input} {...attributes} />
      <FieldError name={name} />
    </div>
  );
}

export function TextArea({ name, label, hint, className, ...input }: FieldProps & Omit<React.ComponentProps<"textarea">, "name">) {
  const { id, attributes } = useField(name, hint);
  return (
    <div className={className}>
      <Label id={id} label={label} hint={hint} />
      <textarea className="input" {...input} {...attributes} />
      <FieldError name={name} />
    </div>
  );
}

export function SelectField({ name, label, hint, className, children, ...input }: FieldProps & Omit<React.ComponentProps<"select">, "name">) {
  const { id, attributes } = useField(name, hint);
  return (
    <div className={className}>
      <Label id={id} label={label} hint={hint} />
      <select className="input" {...input} {...attributes}>
        {children}
      </select>
      <FieldError name={name} />
    </div>
  );
}

/** One question with a few answers, all visible. */
export function ChoiceField({
  name, label, hint, className, options, defaultValue,
}: FieldProps & { options: Record<string, string>; defaultValue?: string }) {
  const id = useId();
  return (
    <fieldset className={className} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="font-semibold">{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap gap-2">
        {Object.entries(options).map(([value, text]) => (
          <label key={value} className="choice">
            <input type="radio" name={name} value={value} defaultChecked={defaultValue === value} />
            <span>{text}</span>
          </label>
        ))}
      </div>
      <FieldError name={name} />
    </fieldset>
  );
}
