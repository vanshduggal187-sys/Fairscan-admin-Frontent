import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import clsx from "clsx";
import { Eye, EyeOff } from "lucide-react";

/* ---------- Brand ---------- */

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className={className} aria-hidden>
      <path d="M3.5 8V5a1.5 1.5 0 0 1 1.5-1.5h3M16 3.5h3A1.5 1.5 0 0 1 20.5 5v3M20.5 16v3a1.5 1.5 0 0 1-1.5 1.5h-3M8 20.5H5A1.5 1.5 0 0 1 3.5 19v-3" />
      <rect x="7.5" y="7.5" width="3.5" height="3.5" rx="0.8" />
      <rect x="13" y="7.5" width="3.5" height="3.5" rx="0.8" />
      <rect x="7.5" y="13" width="3.5" height="3.5" rx="0.8" />
      <rect x="13" y="13" width="3.5" height="3.5" rx="0.8" />
    </svg>
  );
}

export function Logo({ subtitle = "fairscans.com" }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/20 text-brand-light">
        <LogoMark className="h-7 w-7" />
      </div>
      <div className="leading-tight">
        <p className="text-xl font-bold tracking-tight text-white">FairScans</p>
        <p className="text-xs text-white/55">{subtitle}</p>
      </div>
    </div>
  );
}

/* ---------- Button ---------- */

const buttonVariants = {
  primary: "bg-ink text-white hover:bg-ink-soft",
  brand: "bg-brand text-white hover:bg-brand-dark",
  outline: "border border-border bg-surface text-text hover:bg-surface-muted",
  ghost: "text-text-muted hover:bg-surface-muted hover:text-text",
} as const;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof buttonVariants;
  size?: "sm" | "md";
}

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-50",
        buttonVariants[variant],
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm",
        className,
      )}
      {...props}
    />
  );
}

/* ---------- Card ---------- */

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(22,36,46,0.04)]", className)} {...props} />;
}

export function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand", className)}>{children}</div>
  );
}

/* ---------- Notice ---------- */

const noticeTones = {
  danger: "border-danger/30 bg-danger-bg text-danger",
  success: "border-success/30 bg-success-bg text-success",
  warning: "border-warning/30 bg-warning-bg text-warning",
  info: "border-info/30 bg-info-bg text-info",
} as const;

export function Notice({ tone, children, className }: { tone: keyof typeof noticeTones; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={clsx("rounded-xl border p-3 text-sm", noticeTones[tone], className)}>
      {children}
    </div>
  );
}

/* ---------- Text field ---------- */

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: string;
  trailing?: ReactNode;
}

export function TextField({ label, error, hint, trailing, id, className, ...props }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;
  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-text">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error || hint ? messageId : undefined}
          className={clsx(
            "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-soft focus:outline-none focus:ring-2",
            error ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border focus:border-brand focus:ring-brand/20",
            trailing && "pr-11",
            className,
          )}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-2 flex items-center">{trailing}</div>}
      </div>
      {(error || hint) && (
        <p id={messageId} className={clsx("mt-1.5 text-xs", error ? "text-danger" : "text-text-muted")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: Omit<TextFieldProps, "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          title={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((v) => !v)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-text-soft transition-colors hover:bg-surface-muted hover:text-text focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}

/* ---------- Select, text area, checkbox ---------- */

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}

export function SelectField({ label, error, hint, id, className, children, ...props }: SelectFieldProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div>
      <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-text">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={!!error}
        className={clsx(
          "w-full rounded-xl border bg-surface px-3 py-2.5 text-sm text-text focus:outline-none focus:ring-2 disabled:bg-surface-muted disabled:text-text-muted",
          error ? "border-danger focus:ring-danger/20" : "border-border focus:border-brand focus:ring-brand/20",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {(error || hint) && <p className={clsx("mt-1.5 text-xs", error ? "text-danger" : "text-text-muted")}>{error || hint}</p>}
    </div>
  );
}

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string | null;
  hint?: string;
}

export function TextAreaField({ label, error, hint, id, className, ...props }: TextAreaFieldProps) {
  const autoId = useId();
  const areaId = id ?? autoId;
  return (
    <div>
      <label htmlFor={areaId} className="mb-1.5 block text-sm font-medium text-text">
        {label}
      </label>
      <textarea
        id={areaId}
        aria-invalid={!!error}
        rows={3}
        className={clsx(
          "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-soft focus:outline-none focus:ring-2",
          error ? "border-danger focus:ring-danger/20" : "border-border focus:border-brand focus:ring-brand/20",
          className,
        )}
        {...props}
      />
      {(error || hint) && <p className={clsx("mt-1.5 text-xs", error ? "text-danger" : "text-text-muted")}>{error || hint}</p>}
    </div>
  );
}

export function CheckboxField({ label, hint, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-border accent-brand" {...props} />
      <span>
        <span className="font-medium text-text">{label}</span>
        {hint && <span className="block text-xs text-text-muted">{hint}</span>}
      </span>
    </label>
  );
}

/** Small section heading inside a form. */
export function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1">
        <span className="block text-sm font-bold text-text">{title}</span>
        {hint && <span className="block text-xs text-text-muted">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}
