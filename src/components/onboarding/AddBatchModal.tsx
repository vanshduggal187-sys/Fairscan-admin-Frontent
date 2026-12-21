import { useState, type FormEvent } from "react";
import { Modal } from "../Modal";
import { Button, Notice, TextField } from "../ui";
import { useAuth } from "../../lib/auth";
import { LIMITS, batchErrorMessage, createBatch, expiryToday, type Batch } from "../../lib/catalog";
import { check, firstError, useSubmit, type FieldErrors } from "./form";

const FIELDS = ["batch_number", "manufacturing_date", "expiry_date", "manufacturing_location"] as const;
type Field = (typeof FIELDS)[number];

/**
 * Adds a manufacturing batch (lot) to a product: one `product_batches` row, status ACTIVE.
 * Every QR label belongs to a batch; the batch's expiry date is the labels' expiry.
 */
export function AddBatchModal({
  brandId,
  product,
  onClose,
  onCreated,
}: {
  brandId: string;
  product: { product_id: string; name: string; sku: string };
  onClose: () => void;
  onCreated: (batch: Batch) => void;
}) {
  const { authFetch } = useAuth();
  const [v, setV] = useState({ batch_number: "", manufacturing_date: "", expiry_date: "", manufacturing_location: "" });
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
      batch_number: firstError(check.required(v.batch_number, "Batch number"), check.max(v.batch_number, LIMITS.batchNumber)),
      expiry_date:
        v.expiry_date && v.manufacturing_date && v.expiry_date < v.manufacturing_date
          ? "Expiry can't be before the manufacturing date."
          : v.expiry_date && v.expiry_date < expiryToday()
            ? "This date has already passed. Check the year."
            : undefined,
      manufacturing_location: check.max(v.manufacturing_location, LIMITS.location),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const batch = await run(() =>
      createBatch(authFetch, brandId, product.product_id, {
        batch_number: v.batch_number.trim(),
        manufacturing_date: v.manufacturing_date || null,
        expiry_date: v.expiry_date || null,
        manufacturing_location: v.manufacturing_location.trim() || null,
      }),
      { message: (error) => batchErrorMessage(error, "add"), codeFields: { BATCH_NUMBER_TAKEN: "batch_number" } },
    );
    if (batch) onCreated(batch);
  }

  return (
    <Modal
      title="Add batch"
      subtitle={`A manufacturing lot of ${product.name} (${product.sku}).`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="add-batch" variant="brand" disabled={busy}>
            {busy ? "Saving..." : "Save batch"}
          </Button>
        </>
      }
    >
      <form id="add-batch" className="space-y-4" onSubmit={onSubmit} noValidate>
        {formError && <Notice tone="danger">{formError}</Notice>}
        {missing && <Notice tone="danger">The server can't add batches right now (the batches API wasn't found). Please try again later.</Notice>}
        <TextField label="Batch number" placeholder="B-2612-01" maxLength={LIMITS.batchNumber} value={v.batch_number} onChange={set("batch_number")} error={shown.batch_number} hint="The lot number printed on the pack. Unique for this product." required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Manufacturing date" type="date" value={v.manufacturing_date} onChange={set("manufacturing_date")} error={shown.manufacturing_date} />
          <TextField label="Expiry date" type="date" value={v.expiry_date} min={v.manufacturing_date || undefined} onChange={set("expiry_date")} error={shown.expiry_date} hint="Labels of this batch expire at the end of this day" />
        </div>
        <TextField label="Manufacturing location" placeholder="Plant 2, Hyderabad" maxLength={LIMITS.location} value={v.manufacturing_location} onChange={set("manufacturing_location")} error={shown.manufacturing_location} />
        <Notice tone="warning">Check the batch number and dates before saving: a batch can't be edited or deleted yet.</Notice>
      </form>
    </Modal>
  );
}
