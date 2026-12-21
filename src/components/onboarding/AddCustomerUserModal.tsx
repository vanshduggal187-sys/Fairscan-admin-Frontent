import { useState, type FormEvent } from "react";
import { Modal } from "../Modal";
import { MissingEndpointNotice } from "../MissingEndpoint";
import { Button, Notice, SelectField, TextField } from "../ui";
import { useAuth } from "../../lib/auth";
import type { Company } from "../../lib/companies";
import { CUSTOMER_ROLES, LIMITS, createCustomerUser, type CustomerRole, type CustomerUser } from "../../lib/catalog";
import { check, firstError, useSubmit, type FieldErrors } from "./form";

const FIELDS = ["full_name", "email", "phone", "designation", "role"] as const;
type Field = (typeof FIELDS)[number];

/** Invites a person of the customer to the customer portal: one `customer_users` row, status INVITED. */
export function AddCustomerUserModal({ brand, onClose, onCreated }: { brand: Company; onClose: () => void; onCreated: (user: CustomerUser) => void }) {
  const { authFetch } = useAuth();
  const [v, setV] = useState({ full_name: "", email: "", phone: "", designation: "", role: "CUSTOMER_MANAGER" as CustomerRole });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const { busy, formError, missing, serverErrors, run } = useSubmit(FIELDS);
  const shown = { ...errors, ...serverErrors };
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const e: FieldErrors<Field> = {
      full_name: firstError(check.required(v.full_name, "Full name"), check.max(v.full_name, LIMITS.fullName)),
      email: firstError(check.required(v.email, "Email"), check.email(v.email), check.max(v.email, LIMITS.email)),
      phone: firstError(check.phone(v.phone), check.max(v.phone, LIMITS.phone)),
      designation: check.max(v.designation, LIMITS.designation),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const user = await run(() =>
      createCustomerUser(authFetch, brand.brand_id, {
        full_name: v.full_name.trim(),
        email: v.email.trim().toLowerCase(),
        phone: v.phone.trim() || null,
        designation: v.designation.trim() || null,
        role: v.role,
      }),
    );
    if (user) onCreated(user);
  }

  return (
    <Modal
      title="Invite customer user"
      subtitle={`Someone from ${brand.name} who will use the customer portal.`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="add-user" variant="brand" disabled={busy}>
            {busy ? "Sending..." : "Send invite"}
          </Button>
        </>
      }
    >
      <form id="add-user" className="space-y-4" onSubmit={onSubmit} noValidate>
        {missing && <MissingEndpointNotice endpoint="POST /admin/companies/{brand_id}/users" what="invite customer users" />}
        {formError && <Notice tone="danger">{formError}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Full name" placeholder="Asha Verma" maxLength={LIMITS.fullName} value={v.full_name} onChange={set("full_name")} error={shown.full_name} required />
          <TextField label="Email" type="email" placeholder="asha@brand.example" maxLength={LIMITS.email} value={v.email} onChange={set("email")} error={shown.email} hint="Their login. One account per email." required />
          <TextField label="Phone" type="tel" placeholder="+919876543210" maxLength={LIMITS.phone} value={v.phone} onChange={set("phone")} error={shown.phone} />
          <TextField label="Designation" placeholder="Quality Manager" maxLength={LIMITS.designation} value={v.designation} onChange={set("designation")} error={shown.designation} />
        </div>
        <SelectField label="Portal role" value={v.role} onChange={set("role")} hint={CUSTOMER_ROLES.find((r) => r.value === v.role)?.hint}>
          {CUSTOMER_ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </SelectField>
      </form>
    </Modal>
  );
}
