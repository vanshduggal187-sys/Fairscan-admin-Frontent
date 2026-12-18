import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { Button, Notice, PasswordField, TextField } from "../components/ui";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

type Field = "first_name" | "last_name" | "phone_number" | "email" | "password" | "confirm";
type Errors = Partial<Record<Field, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+[1-9][0-9]{7,14}$/;
const MIN_PASSWORD = 12; // the backend's minimum

function validate(v: Record<Field, string>): Errors {
  const phone = v.phone_number.replace(/[\s().-]/g, "");
  return {
    first_name: v.first_name.trim() ? undefined : "First name is required.",
    last_name: v.last_name.trim() ? undefined : "Last name is required.",
    phone_number: !phone
      ? "Phone number is required."
      : PHONE.test(phone)
        ? undefined
        : "Enter the phone number with its country code, for example +919876543210.",
    email: !v.email.trim() ? "Email is required." : EMAIL.test(v.email.trim()) ? undefined : "Enter a valid email address.",
    password: !v.password
      ? "Password is required."
      : v.password.length < MIN_PASSWORD
        ? `Password must be at least ${MIN_PASSWORD} characters.`
        : undefined,
    confirm: !v.confirm ? "Please confirm your password." : v.confirm === v.password ? undefined : "Passwords do not match.",
  };
}

export function SignupPage() {
  const { admin, signup } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<Field, string>>({
    first_name: "",
    last_name: "",
    phone_number: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (admin) return <Navigate to="/" replace />;

  const bind = (field: Field) => ({
    value: values[field],
    error: errors[field],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [field]: e.target.value }));
      if (errors[field]) setErrors((x) => ({ ...x, [field]: undefined }));
    },
  });

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = validate(values);
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    try {
      await signup({
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        phone_number: values.phone_number.replace(/[\s().-]/g, ""),
        email: values.email.trim(),
        password: values.password,
      });
      navigate("/login", { replace: true, state: { created: true } });
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldErrors: Errors = {};
        for (const f of error.fields) if (f.field in values) fieldErrors[f.field as Field] = f.message;
        setErrors(fieldErrors);
        setFormError(error.fields.length ? null : error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create admin account"
      subtitle="For FairScans staff. Use your company email address."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-brand-dark hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {formError && <Notice tone="danger">{formError}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <TextField label="First name" placeholder="Asha" autoComplete="given-name" {...bind("first_name")} />
          <TextField label="Last name" placeholder="Verma" autoComplete="family-name" {...bind("last_name")} />
        </div>
        <TextField label="Phone number" type="tel" placeholder="+919876543210" autoComplete="tel" {...bind("phone_number")} />
        <TextField label="Email address" type="email" placeholder="admin@fairscans.com" autoComplete="email" {...bind("email")} />
        <PasswordField
          label="Password"
          placeholder="At least 12 characters"
          autoComplete="new-password"
          {...bind("password")}
        />
        <PasswordField label="Confirm password" placeholder="••••••••" autoComplete="new-password" {...bind("confirm")} />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Creating account..." : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
}
