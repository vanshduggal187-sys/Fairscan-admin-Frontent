import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { Button, Notice, PasswordField, TextField } from "../components/ui";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface LocationState {
  from?: string;
  created?: boolean;
}

export function LoginPage() {
  const { admin, expired, login } = useAuth();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as LocationState;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (admin) return <Navigate to={state.from ?? "/"} replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = {
      email: !email.trim() ? "Email is required." : EMAIL.test(email.trim()) ? undefined : "Enter a valid email address.",
      password: password ? undefined : "Password is required.",
    };
    setErrors(next);
    setFormError(null);
    if (next.email || next.password) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(state.from ?? "/", { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors({ email: error.fieldMessage("email"), password: error.fieldMessage("password") });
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
      title="FairScans Admin"
      subtitle="Sign in with your FairScans staff account"
      footer={
        <>
          Don't have an account?{" "}
          <Link to="/signup" className="font-semibold text-brand-dark hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {expired && <Notice tone="warning">Your session has expired. Please sign in again.</Notice>}
        {state.created && <Notice tone="success">Account created. Please sign in with your new credentials.</Notice>}
        {formError && <Notice tone="danger">{formError}</Notice>}

        <TextField
          label="Email address"
          type="email"
          placeholder="admin@fairscans.com"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((x) => ({ ...x, email: undefined }));
          }}
          error={errors.email}
          required
        />
        <PasswordField
          label="Password"
          placeholder="••••••••"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((x) => ({ ...x, password: undefined }));
          }}
          error={errors.password}
          required
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
