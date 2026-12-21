import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "../Modal";
import { MissingEndpointNotice } from "../MissingEndpoint";
import { Button, FormSection, Notice, SelectField, TextAreaField, TextField } from "../ui";
import { useAuth } from "../../lib/auth";
import type { Company, CompanyProduct } from "../../lib/companies";
import { LIMITS, createProduct } from "../../lib/catalog";
import { check, firstError, useSubmit, type FieldErrors } from "./form";

const FIELDS = ["sku", "name", "category", "description", "image_url", "attributes"] as const;
type Field = (typeof FIELDS)[number];

/** Adds a product (SKU) to a brand: one `products` row. QR labels are always tied to one product. */
export function AddProductModal({ brand, onClose, onCreated }: { brand: Company; onClose: () => void; onCreated: (product: CompanyProduct) => void }) {
  const { authFetch } = useAuth();
  const [v, setV] = useState({ sku: "", name: "", category: "", description: "", image_url: "", status: "ACTIVE" as "ACTIVE" | "INACTIVE" });
  const [attributes, setAttributes] = useState<{ key: string; value: string }[]>([{ key: "", value: "" }]);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const { busy, formError, missing, serverErrors, run } = useSubmit(FIELDS);
  const shown = { ...errors, ...serverErrors };
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const filled = attributes.filter((a) => a.key.trim() || a.value.trim());
    const keys = filled.map((a) => a.key.trim().toLowerCase());
    const e: FieldErrors<Field> = {
      sku: firstError(check.required(v.sku, "SKU"), check.max(v.sku, LIMITS.sku)),
      name: firstError(check.required(v.name, "Product name"), check.max(v.name, LIMITS.productName)),
      category: check.max(v.category, LIMITS.category),
      image_url: check.https(v.image_url),
      attributes: filled.some((a) => !a.key.trim())
        ? "Every attribute needs a name."
        : new Set(keys).size !== keys.length
          ? "Attribute names must be different."
          : undefined,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const product = await run(() =>
      createProduct(authFetch, brand.brand_id, {
        sku: v.sku.trim(),
        name: v.name.trim(),
        category: v.category.trim() || null,
        description: v.description.trim() || null,
        image_url: v.image_url.trim() || null,
        attributes: Object.fromEntries(filled.map((a) => [a.key.trim(), a.value.trim()])),
        status: v.status,
      }),
    );
    if (product) onCreated(product);
  }

  return (
    <Modal
      title="Add product"
      subtitle={`A product (SKU) of ${brand.name}. QR labels are generated per product and batch.`}
      onClose={onClose}
      busy={busy}
      width="max-w-2xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="add-product" variant="brand" disabled={busy}>
            {busy ? "Saving..." : "Save product"}
          </Button>
        </>
      }
    >
      <form id="add-product" className="space-y-6" onSubmit={onSubmit} noValidate>
        {missing && <MissingEndpointNotice endpoint="POST /admin/companies/{brand_id}/products" what="create products" />}
        {formError && <Notice tone="danger">{formError}</Notice>}

        <FormSection title="Product" hint="The name, description and image appear on the consumer's verify screen.">
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <TextField label="SKU" placeholder="MV-PARA-500" maxLength={LIMITS.sku} value={v.sku} onChange={set("sku")} error={shown.sku} hint="Brand's own code, unique per brand" required />
            <TextField label="Product name" placeholder="Paracetamol 500 mg, 10 tablets" maxLength={LIMITS.productName} value={v.name} onChange={set("name")} error={shown.name} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Category" placeholder="Pharmaceuticals" maxLength={LIMITS.category} value={v.category} onChange={set("category")} error={shown.category} />
            <SelectField label="Status" value={v.status} onChange={set("status")} hint="Only active products can get new QR labels">
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </SelectField>
          </div>
          <TextAreaField label="Description" placeholder="Shown to consumers after a genuine scan" value={v.description} onChange={set("description")} error={shown.description} />
          <TextField label="Image link (optional)" type="url" placeholder="https://cdn.brand.example/paracetamol.png" value={v.image_url} onChange={set("image_url")} error={shown.image_url} hint="Leave empty if the customer has no image" />
        </FormSection>

        <FormSection title="Attributes (optional)" hint="Size, colour, ingredients... Saved as key/value pairs, no fixed list.">
          <div className="space-y-2">
            {attributes.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
                <input
                  aria-label={`Attribute ${i + 1} name`}
                  placeholder="Name, e.g. Pack size"
                  value={a.key}
                  onChange={(e) => setAttributes((list) => list.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}
                  className="rounded-xl border border-border px-3 py-2 text-sm placeholder:text-text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <input
                  aria-label={`Attribute ${i + 1} value`}
                  placeholder="Value, e.g. 10 tablets"
                  value={a.value}
                  onChange={(e) => setAttributes((list) => list.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  className="rounded-xl border border-border px-3 py-2 text-sm placeholder:text-text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <button
                  type="button"
                  aria-label={`Remove attribute ${i + 1}`}
                  onClick={() => setAttributes((list) => (list.length === 1 ? [{ key: "", value: "" }] : list.filter((_, j) => j !== i)))}
                  className="rounded-lg p-2 text-text-muted hover:bg-surface-muted hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {shown.attributes && <p className="text-xs text-danger">{shown.attributes}</p>}
          <Button type="button" variant="ghost" size="sm" onClick={() => setAttributes((list) => [...list, { key: "", value: "" }])}>
            <Plus className="h-4 w-4" /> Add attribute
          </Button>
        </FormSection>
      </form>
    </Modal>
  );
}
