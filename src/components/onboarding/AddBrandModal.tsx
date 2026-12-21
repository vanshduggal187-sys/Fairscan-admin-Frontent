import { useState, type FormEvent } from "react";
import { Modal } from "../Modal";
import { MissingEndpointNotice } from "../MissingEndpoint";
import { Button, CheckboxField, FormSection, Notice, SelectField, TextField } from "../ui";
import { useAuth } from "../../lib/auth";
import type { Company } from "../../lib/companies";
import { CODE_PATTERN, CUSTOMER_ROLES, LIMITS, createBrand, createCustomerUser, suggestBrandCode, type CustomerRole } from "../../lib/catalog";
import { check, firstError, useSubmit, type FieldErrors } from "./form";

const FIELDS = ["name", "brand_code", "support_email", "support_phone", "full_name", "email", "phone", "designation"] as const;
type Field = (typeof FIELDS)[number];

/**
 * Onboards a customer: one `brands` row, and optionally its first `customer_users` row
 * (status INVITED, invited_by = the signed-in admin, set by the server).
 */
export function AddBrandModal({ onClose, onCreated }: { onClose: () => void; onCreated: (company: Company) => void }) {
  const { authFetch } = useAuth();
  const [v, setV] = useState({
    name: "",
    brand_code: "",
    support_email: "",
    support_phone: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
    full_name: "",
    email: "",
    phone: "",
    designation: "",
    role: "CUSTOMER_ADMIN" as CustomerRole,
  });
  const [codeTouched, setCodeTouched] = useState(false);
  const [withUser, setWithUser] = useState(true);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [created, setCreated] = useState<Company | null>(null); // brand saved, user invite failed
  const { busy, formError, missing, serverErrors, run, setFormError } = useSubmit(FIELDS);
  const shown = { ...errors, ...serverErrors };

  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setV((x) => {
      const next = { ...x, [key]: value };
      if (key === "name" && !codeTouched) next.brand_code = suggestBrandCode(value);
      return next;
    });
    if (key in errors) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  function validate(): FieldErrors<Field> {
    const code = v.brand_code.trim();
    const e: FieldErrors<Field> = {
      name: firstError(check.required(v.name, "Brand name"), check.max(v.name, LIMITS.brandName)),
      brand_code: firstError(
        check.required(code, "Brand code"),
        code && !CODE_PATTERN.test(code) ? "Use capital letters, digits and dashes only." : undefined,
        check.max(code, LIMITS.brandCode),
      ),
      support_email: firstError(check.email(v.support_email), check.max(v.support_email, LIMITS.email)),
      support_phone: firstError(check.phone(v.support_phone), check.max(v.support_phone, LIMITS.phone)),
    };
    if (withUser) {
      e.full_name = firstError(check.required(v.full_name, "Full name"), check.max(v.full_name, LIMITS.fullName));
      e.email = firstError(check.required(v.email, "Email"), check.email(v.email), check.max(v.email, LIMITS.email));
      e.phone = firstError(check.phone(v.phone), check.max(v.phone, LIMITS.phone));
      e.designation = check.max(v.designation, LIMITS.designation);
    }
    return e;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;

    await run(async () => {
      const brand =
        created ??
        (await createBrand(authFetch, {
          name: v.name.trim(),
          brand_code: v.brand_code.trim(),
          support_email: v.support_email.trim() || null,
          support_phone: v.support_phone.trim() || null,
          status: v.status,
        }));
      setCreated(brand);
      if (withUser) {
        try {
          await createCustomerUser(authFetch, brand.brand_id, {
            full_name: v.full_name.trim(),
            email: v.email.trim().toLowerCase(),
            phone: v.phone.trim() || null,
            designation: v.designation.trim() || null,
            role: v.role,
          });
        } catch (err) {
          setFormError(`${brand.name} was created, but the user invite failed. Fix it and press Save again, or skip it.`);
          throw err;
        }
      }
      onCreated(brand);
    });
  }

  return (
    <Modal
      title="Add brand"
      subtitle="A brand is a FairScans customer. Its products and QR labels are added under it."
      onClose={() => (created ? onCreated(created) : onClose())}
      busy={busy}
      width="max-w-2xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => (created ? onCreated(created) : onClose())} disabled={busy}>
            {created ? "Skip the user" : "Cancel"}
          </Button>
          <Button type="submit" form="add-brand" variant="brand" disabled={busy}>
            {busy ? "Saving..." : created ? "Invite user" : "Save brand"}
          </Button>
        </>
      }
    >
      <form id="add-brand" className="space-y-6" onSubmit={onSubmit} noValidate>
        {missing && <MissingEndpointNotice endpoint={created ? "POST /admin/companies/{brand_id}/users" : "POST /admin/companies"} what={created ? "invite customer users" : "create brands"} />}
        {formError && <Notice tone={created ? "warning" : "danger"}>{formError}</Notice>}

        <FormSection title="Brand details" hint="Saved in brands. The brand name is shown to consumers on the verify screen.">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <TextField label="Brand name" placeholder="Kesari Grove Spices" maxLength={LIMITS.brandName} value={v.name} onChange={set("name")} error={shown.name} disabled={!!created} required />
            <TextField
              label="Brand code"
              placeholder="KGSPICE"
              maxLength={LIMITS.brandCode}
              value={v.brand_code}
              onChange={(e) => {
                setCodeTouched(true);
                set("brand_code")({ target: { value: e.target.value.toUpperCase() } });
              }}
              error={shown.brand_code}
              hint="Unique. Starts every QR serial."
              disabled={!!created}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Support email" type="email" placeholder="care@brand.example" maxLength={LIMITS.email} value={v.support_email} onChange={set("support_email")} error={shown.support_email} hint="Where consumers send complaints" disabled={!!created} />
            <TextField label="Support phone" type="tel" placeholder="+911800123456" maxLength={LIMITS.phone} value={v.support_phone} onChange={set("support_phone")} error={shown.support_phone} hint="Customer care number" disabled={!!created} />
          </div>
          <SelectField label="Status" value={v.status} onChange={set("status")} hint="Only active brands can get new QR labels. Suspending is done later, from the brand." disabled={!!created}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </SelectField>
        </FormSection>

        <div className="border-t border-border pt-5">
          <CheckboxField
            label="Invite the customer's first user now"
            hint="They get an invite to set a password for the customer portal. You can add more users later."
            checked={withUser}
            onChange={(e) => setWithUser(e.target.checked)}
          />
        </div>

        {withUser && (
          <FormSection title="First customer user" hint="Saved in customer_users with status Invited.">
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
          </FormSection>
        )}
      </form>
    </Modal>
  );
}
