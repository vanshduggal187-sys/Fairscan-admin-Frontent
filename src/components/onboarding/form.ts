import { useCallback, useState } from "react";
import { ApiError, isMissingEndpoint } from "../../lib/api";

/** Field checks shared by the onboarding forms. Each returns an error message or undefined. */
export const check = {
  required: (v: string, label: string) => (v.trim() ? undefined : `${label} is required.`),
  max: (v: string, n: number) => (v.trim().length > n ? `Use at most ${n} characters.` : undefined),
  email: (v: string) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? undefined : "Enter a valid email address."),
  phone: (v: string) =>
    !v.trim() || /^\+?[0-9][0-9 ().-]{6,28}$/.test(v.trim()) ? undefined : "Enter a phone number, with country code (e.g. +911800123456).",
  https: (v: string) => {
    if (!v.trim()) return undefined;
    try {
      return new URL(v.trim()).protocol === "https:" ? undefined : "Use an https:// link.";
    } catch {
      return "Enter a full link, starting with https://";
    }
  },
};

export const firstError = (...results: (string | undefined)[]) => results.find(Boolean);

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export interface SubmitOptions<K extends string> {
  /** The form-level message for an API error (default: the server's message). */
  message?: (error: ApiError) => string;
  /** error.code → the field the message belongs on, e.g. { BATCH_NUMBER_TAKEN: "batch_number" }. */
  codeFields?: Partial<Record<string, K>>;
}

/**
 * Runs a form submit: tracks busy, maps the server's 422 field messages onto the form's fields,
 * and tells a missing backend route (not deployed yet) apart from other errors.
 */
export function useSubmit<K extends string>(fields: readonly K[]) {
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors<K>>({});

  const run = useCallback(
    async <T,>(action: () => Promise<T>, options: SubmitOptions<K> = {}): Promise<T | undefined> => {
      setBusy(true);
      setFormError(null);
      setMissing(false);
      setServerErrors({});
      try {
        return await action();
      } catch (e) {
        if (isMissingEndpoint(e)) {
          setMissing(true);
        } else if (e instanceof ApiError) {
          const mapped: FieldErrors<K> = {};
          const unmapped: string[] = [];
          for (const f of e.fields) {
            const key = fields.find((k) => f.field === k || f.field.endsWith(`.${k}`));
            if (key) mapped[key] ??= f.message;
            else unmapped.push(f.message);
          }
          const message = options.message?.(e) ?? e.message;
          const codeField = options.codeFields?.[e.code];
          if (codeField && !mapped[codeField]) mapped[codeField] = message;
          setServerErrors(mapped);
          // Say it at the top unless every message already sits on a field of the form.
          const onFields = Object.keys(mapped).length > 0;
          setFormError(unmapped.length ? unmapped.join(" ") : onFields ? null : message);
        } else {
          setFormError("Something went wrong. Please try again.");
        }
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [fields],
  );

  return { busy, formError, missing, serverErrors, run, setFormError };
}
