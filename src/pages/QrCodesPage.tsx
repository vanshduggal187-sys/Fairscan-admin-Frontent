import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import clsx from "clsx";
import { ArrowRight, CheckCircle2, Download, Eye, QrCode, ShieldAlert } from "lucide-react";
import { Button, Card, IconTile, Notice, SelectField, TextField } from "../components/ui";
import { PdfViewer } from "../components/PdfViewer";
import { PageHeader } from "../layouts/AdminLayout";
import { ApiError, saveFile, type DownloadedFile } from "../lib/api";
import { canManage, roleLabel, useAuth } from "../lib/auth";
import { listAllCompanies, type Company, type CompanyProduct } from "../lib/companies";
import {
  CODE_PATTERN,
  LIMITS,
  batchBlocked,
  batchErrorMessage,
  defaultSerialPrefix,
  generateLabels,
  getCodeJob,
  listAllBatches,
  listAllProducts,
  type Batch,
  type CodeJobInfo,
} from "../lib/catalog";
import { formatDate, formatNumber } from "../lib/format";
import { toApiError } from "../lib/usePagedList";

/** A YYYY-MM-DD column as a local calendar date ("31 Dec 2027"). */
const day = (ymd: string) => formatDate(new Date(`${ymd}T00:00:00`));

const QUICK_QUANTITIES = [100, 250, 500, 1000];

/** What happens once the labels are generated: open the PDF dialog, or save the PDF. */
type Action = "view" | "download";

interface Result {
  file: DownloadedFile;
  job: CodeJobInfo | null;
  reference: string;
  quantity: number;
}

/* ---------- Summary ---------- */

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2.5 text-sm last:border-0">
      <span className="text-text-muted">{label}</span>
      <span className="text-right font-medium text-text">{children}</span>
    </div>
  );
}

const placeholder = <span className="font-normal text-text-soft">Not chosen</span>;

/* ---------- Page ---------- */

export function QrCodesPage() {
  const { admin, authFetch } = useAuth();
  const [params, setParams] = useSearchParams();
  const allowed = canManage(admin);

  // Choices
  const [brands, setBrands] = useState<Company[] | null>(null);
  const [brandsError, setBrandsError] = useState<ApiError | null>(null);
  const [products, setProducts] = useState<CompanyProduct[] | null>(null);
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [listError, setListError] = useState<ApiError | null>(null);
  const [batchError, setBatchError] = useState<ApiError | null>(null);
  const [batchLoads, setBatchLoads] = useState(0); // bump to load the batches again

  const brandId = params.get("brand") ?? "";
  const productId = params.get("product") ?? "";
  const [batchId, setBatchId] = useState("");
  const [quantity, setQuantity] = useState("100");
  const [prefix, setPrefix] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ brand?: string; product?: string; batch?: string; quantity?: string; prefix?: string }>({});

  // Generation
  const [busy, setBusy] = useState<Action | null>(null); // which button is running
  const running = useRef(false); // set at once, so a double click can't start a second job before the buttons disable
  /** The key of a request whose answer was lost: the same labels asked for again reuse it, so they can't be made twice. */
  const unanswered = useRef<{ key: string; labels: string } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [viewing, setViewing] = useState(false);

  const brand = brands?.find((b) => b.brand_id === brandId) ?? null;
  const product = products?.find((p) => p.product_id === productId) ?? null;
  const batch = batches?.find((b) => b.batch_id === batchId) ?? null;

  const choose = (next: { brand?: string; product?: string }) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    setParams(p, { replace: true });
  };

  // Brands
  useEffect(() => {
    let current = true;
    listAllCompanies(authFetch)
      .then((all) => current && setBrands(all))
      .catch((e) => current && setBrandsError(toApiError(e)));
    return () => {
      current = false;
    };
  }, [authFetch]);

  // Products of the chosen brand
  useEffect(() => {
    setProducts(null);
    setListError(null);
    if (!brandId) return;
    let current = true;
    listAllProducts(authFetch, brandId)
      .then((all) => current && setProducts(all))
      .catch((e) => current && setListError(toApiError(e)));
    return () => {
      current = false;
    };
  }, [authFetch, brandId]);

  // Batches of the chosen product
  useEffect(() => {
    setBatches(null);
    setBatchError(null);
    setBatchId("");
    if (!brandId || !productId) return;
    let current = true;
    listAllBatches(authFetch, brandId, productId)
      .then((all) => {
        if (!current) return;
        setBatches(all);
        setBatchId(all.find((b) => !batchBlocked(b))?.batch_id ?? "");
      })
      .catch((e) => current && setBatchError(toApiError(e)));
    return () => {
      current = false;
    };
  }, [authFetch, brandId, productId, batchLoads]);

  // The generated file is the only copy of the labels: warn before the tab closes until it is saved.
  useEffect(() => {
    if (!result || downloaded) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [result, downloaded]);

  const qty = Number(quantity);
  const serialPrefix = prefix.trim() || (brand ? defaultSerialPrefix(brand.brand_code) : "");
  const sampleSerial = serialPrefix ? `${serialPrefix}${"1".padStart(10, "0")}` : "";
  const activeBrands = useMemo(() => brands?.filter((b) => b.status === "ACTIVE").length ?? 0, [brands]);
  const companyLink = brand ? `/companies/${brand.brand_id}` : "/companies";

  function validate() {
    const e: typeof fieldErrors = {
      brand: brand ? (brand.status === "ACTIVE" ? undefined : "Only active brands can get new labels.") : "Choose a brand.",
      product: product ? (product.status === "ACTIVE" ? undefined : "Only active products can get new labels.") : "Choose a product.",
      batch: !batch ? "Choose a batch." : batchBlocked(batch) ? `This batch is ${batchBlocked(batch)}, so it can't get new labels.` : undefined,
      quantity:
        !Number.isInteger(qty) || qty < 1
          ? "Enter how many QR codes you need (a whole number)."
          : qty > LIMITS.maxLabelsPerJob
            ? `At most ${formatNumber(LIMITS.maxLabelsPerJob)} per job. Run several jobs for more.`
            : undefined,
      prefix:
        prefix.trim() && (!CODE_PATTERN.test(prefix.trim()) || prefix.trim().length > LIMITS.serialPrefix)
          ? `Capital letters, digits and dashes, at most ${LIMITS.serialPrefix} characters.`
          : undefined,
    };
    setFieldErrors(e);
    return !Object.values(e).some(Boolean);
  }

  // Every call creates new labels, so both actions end on the result panel: viewing and then
  // downloading there reuses the same file instead of generating a second set.
  async function generate(action: Action) {
    if (running.current || !allowed || !validate() || !product) return;
    running.current = true;
    setBusy(action);
    setError(null);
    const request = { product_id: product.product_id, batch_id: batchId, quantity: qty, serial_prefix: prefix.trim() || undefined };
    const labels = JSON.stringify(request);
    const key = unanswered.current?.labels === labels ? unanswered.current.key : crypto.randomUUID();
    unanswered.current = { key, labels };
    try {
      const file = await generateLabels(authFetch, action, request, key);
      unanswered.current = null;
      if (action === "download") saveFile(file);
      const jobId = file.headers.get("X-Job-Id");
      const reference = file.headers.get("X-Job-Reference") ?? "";
      const job = jobId ? await getCodeJob(authFetch, jobId).catch(() => null) : null;
      setDownloaded(action === "download");
      setViewing(action === "view");
      setResult({ file, job, reference, quantity: qty });
    } catch (e) {
      const failure = toApiError(e);
      // No answer (0) or a server fault: the labels may exist, so keep the key for a retry. A clear refusal ends it.
      if (failure.status > 0 && failure.status < 500) unanswered.current = null;
      setFieldErrors((x) => ({ ...x, quantity: failure.fieldMessage("quantity"), prefix: failure.fieldMessage("serial_prefix") }));
      setError(failure);
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void generate("view");
  }

  function download() {
    if (!result) return;
    saveFile(result.file);
    setDownloaded(true);
  }

  function generateMore() {
    if (!downloaded && !window.confirm("You haven't downloaded this file yet, and it can't be downloaded again later. Start a new job anyway?")) return;
    setResult(null);
    setViewing(false);
    setError(null);
  }

  return (
    <>
      <PageHeader eyebrow="Labels" title="QR Codes" description="Generate QR labels for a product batch, then view, print or download them as a PDF." />

      {!allowed && admin && (
        <Notice tone="warning" className="mb-4 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Your role ({roleLabel(admin.role)}) can view this page but not generate labels. Ask a Super Admin or Operations admin.
        </Notice>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* ---------- Generate form ---------- */}
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <IconTile className="h-10 w-10">
              <QrCode className="h-5 w-5" strokeWidth={1.8} />
            </IconTile>
            <div>
              <h2 className="text-base font-bold text-text">Generate QR codes</h2>
              <p className="text-xs text-text-muted">Choose which product batch the labels are for and how many you need.</p>
            </div>
          </div>

          {result ? (
            <div className="mt-5 space-y-4">
              <Notice tone="success" className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {formatNumber(result.job?.quantity ?? result.quantity)} QR codes generated
                  {result.reference && (
                    <>
                      {" "}
                      as job <strong>{result.reference}</strong>
                    </>
                  )}
                  .
                </span>
              </Notice>

              <div className="grid gap-3 sm:grid-cols-2">
                <Button variant="brand" className="py-3" onClick={() => setViewing(true)}>
                  <Eye className="h-4 w-4" /> View PDF
                </Button>
                <Button variant="outline" className="py-3" onClick={download}>
                  <Download className="h-4 w-4" /> Download PDF
                </Button>
              </div>

              {downloaded ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Saved as {result.file.filename}
                </p>
              ) : (
                <Notice tone="warning">
                  Download the file before you leave this page. It is the only copy of these labels and can't be downloaded again from the server. If it
                  is lost or leaked, revoke the job and generate a new one.
                </Notice>
              )}

              {result.job && (
                <div className="rounded-xl border border-border px-4">
                  <SummaryRow label="Serials">
                    {result.job.first_serial} → {result.job.last_serial}
                  </SummaryRow>
                  <SummaryRow label="Product">
                    {result.job.product_name} <span className="text-text-muted">({result.job.sku})</span>
                  </SummaryRow>
                  <SummaryRow label="Batch">{result.job.batch_number}</SummaryRow>
                  <SummaryRow label="Labels expire">{result.job.expiry_date ? day(result.job.expiry_date) : "Never (batch has no expiry date)"}</SummaryRow>
                </div>
              )}

              <Button variant="ghost" onClick={generateMore}>
                Generate more QR codes
              </Button>
            </div>
          ) : (
            <form className="mt-5 space-y-5" onSubmit={onSubmit} noValidate>
              {brandsError && <Notice tone="danger">{brandsError.message}</Notice>}
              {listError && <Notice tone="danger">{listError.message}</Notice>}
              {error && (
                <Notice tone="danger">
                  {error.status === 403 ? "Your role can't generate labels. Ask a Super Admin or Operations admin." : error.message}
                </Notice>
              )}

              {/* 1. Brand */}
              <SelectField
                label="1. Brand"
                value={brandId}
                onChange={(e) => {
                  choose({ brand: e.target.value, product: "" });
                  setFieldErrors({});
                }}
                error={fieldErrors.brand}
                disabled={!brands || !allowed}
                hint={brands ? `${activeBrands} of ${brands.length} brands can get new labels` : undefined}
              >
                <option value="">{brands ? "Choose a brand" : "Loading brands..."}</option>
                {brands?.map((b) => (
                  <option key={b.brand_id} value={b.brand_id} disabled={b.status !== "ACTIVE"}>
                    {b.name} ({b.brand_code}){b.status !== "ACTIVE" ? ` · ${b.status.toLowerCase()}` : ""}
                  </option>
                ))}
              </SelectField>

              {/* 2. Product */}
              <div>
                <SelectField
                  label="2. Product"
                  value={productId}
                  onChange={(e) => {
                    choose({ product: e.target.value });
                    setFieldErrors((x) => ({ ...x, product: undefined, batch: undefined }));
                  }}
                  error={fieldErrors.product}
                  disabled={!brandId || !products || !allowed}
                  hint={brandId && products ? `${products.filter((p) => p.status === "ACTIVE").length} active products` : "Choose a brand first"}
                >
                  <option value="">{!brandId ? "—" : products ? (products.length ? "Choose a product" : "This brand has no products yet") : "Loading products..."}</option>
                  {products?.map((p) => (
                    <option key={p.product_id} value={p.product_id} disabled={p.status !== "ACTIVE"}>
                      {p.name} ({p.sku}){p.status !== "ACTIVE" ? " · inactive" : ""}
                    </option>
                  ))}
                </SelectField>
                {brand && products?.length === 0 && (
                  <Link to={companyLink} className="mt-1.5 inline-block text-xs font-semibold text-brand-dark hover:underline">
                    Add products on the {brand.name} page →
                  </Link>
                )}
              </div>

              {/* 3. Batch */}
              <div>
                <SelectField
                  label="3. Batch"
                  value={batchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    setFieldErrors((x) => ({ ...x, batch: undefined }));
                  }}
                  error={fieldErrors.batch}
                  disabled={!productId || !batches || !allowed}
                  hint={productId ? "The batch's expiry date becomes the labels' expiry" : "Choose a product first"}
                >
                  <option value="">
                    {!productId
                      ? "—"
                      : batchError
                        ? "Couldn't load batches"
                        : batches
                          ? batches.length
                            ? "Choose a batch"
                            : "This product has no batches yet"
                          : "Loading batches..."}
                  </option>
                  {batches?.map((b) => (
                    <option key={b.batch_id} value={b.batch_id} disabled={!!batchBlocked(b)}>
                      {b.batch_number}
                      {b.expiry_date ? ` · expires ${day(b.expiry_date)}` : " · no expiry"}
                      {batchBlocked(b) ? ` · ${batchBlocked(b)}` : ""}
                    </option>
                  ))}
                </SelectField>
                {batchError && (
                  <div className="mt-2 flex flex-wrap items-center gap-2" role="alert">
                    <p className="text-xs text-danger">{batchErrorMessage(batchError, "list")}</p>
                    {batchError.status !== 401 && batchError.status !== 403 && (
                      <Button type="button" variant="outline" size="sm" onClick={() => setBatchLoads((n) => n + 1)}>
                        Retry
                      </Button>
                    )}
                  </div>
                )}
                {brand && product && batches && batches.length > 0 && batches.every((b) => batchBlocked(b)) && (
                  <p className="mt-1.5 text-xs text-text-muted">Every batch of this product is expired, recalled or closed. Add a new batch to generate labels.</p>
                )}
                {brand && product && batches && (batches.length === 0 || batches.every((b) => batchBlocked(b))) && (
                  <Link to={companyLink} className="mt-1.5 inline-block text-xs font-semibold text-brand-dark hover:underline">
                    Add a batch on the {brand.name} page →
                  </Link>
                )}
              </div>

              {/* 4. Quantity */}
              <div>
                <TextField
                  label="4. How many QR codes?"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={LIMITS.maxLabelsPerJob}
                  step={1}
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setFieldErrors((x) => ({ ...x, quantity: undefined }));
                  }}
                  error={fieldErrors.quantity}
                  hint={`One QR per pack. 1 to ${formatNumber(LIMITS.maxLabelsPerJob)} per job.`}
                  disabled={!allowed}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_QUANTITIES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!allowed}
                      onClick={() => {
                        setQuantity(String(n));
                        setFieldErrors((x) => ({ ...x, quantity: undefined }));
                      }}
                      className={clsx(
                        "rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                        qty === n ? "border-brand bg-brand-soft text-brand-dark" : "border-border text-text-muted hover:text-text",
                      )}
                    >
                      {formatNumber(n)}
                    </button>
                  ))}
                </div>
              </div>

              <details className="rounded-xl border border-border px-4 py-3">
                <summary className="cursor-pointer text-sm font-semibold text-text">Advanced options</summary>
                <div className="mt-4">
                  <TextField
                    label="Serial prefix (optional)"
                    placeholder={brand ? defaultSerialPrefix(brand.brand_code) : "BRANDCODE-YYMM-"}
                    value={prefix}
                    maxLength={LIMITS.serialPrefix}
                    onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                    error={fieldErrors.prefix}
                    hint="Printed under every QR. Leave empty for the brand code and month."
                    disabled={!allowed}
                  />
                </div>
              </details>

              <div className="grid gap-3 sm:grid-cols-2">
                <Button type="submit" variant="brand" className="py-3" disabled={!!busy || !allowed}>
                  <QrCode className="h-4 w-4" /> {busy === "view" ? "Generating..." : "Generate QR codes"}
                </Button>
                <Button type="button" variant="outline" className="py-3" disabled={!!busy || !allowed} onClick={() => void generate("download")}>
                  <Download className="h-4 w-4" /> {busy === "download" ? "Preparing download..." : "Download QR codes"}
                </Button>
              </div>
              {!busy && (
                <p className="text-center text-xs text-text-muted">
                  Generate opens the PDF to view and print. Download saves it as one PDF. Each creates a new set of labels.
                </p>
              )}
              {busy && <p className="text-center text-xs text-text-muted">Large jobs take a few seconds. Keep this page open.</p>}
            </form>
          )}
        </Card>

        {/* ---------- Summary ---------- */}
        <Card className="h-fit p-5">
          <h2 className="text-base font-bold text-text">What will be generated</h2>
          <p className="text-xs text-text-muted">Check this before you generate: printed labels can't be changed.</p>
          <div className="mt-3">
            <SummaryRow label="Brand">{brand ? `${brand.name} (${brand.brand_code})` : placeholder}</SummaryRow>
            <SummaryRow label="Product">{product ? `${product.name} (${product.sku})` : placeholder}</SummaryRow>
            <SummaryRow label="Batch">
              {batch ? batch.batch_number : placeholder}
            </SummaryRow>
            <SummaryRow label="Labels expire">{batch ? (batch.expiry_date ? `End of ${day(batch.expiry_date)}` : "Never (no expiry date)") : placeholder}</SummaryRow>
            <SummaryRow label="QR codes">{Number.isInteger(qty) && qty > 0 ? formatNumber(qty) : placeholder}</SummaryRow>
            <SummaryRow label="First serial">{sampleSerial ? <span className="font-mono text-xs">{sampleSerial}*</span> : placeholder}</SummaryRow>
          </div>
          <p className="mt-3 text-[11px] text-text-muted">
            * Numbers continue from the last serial with this prefix. Each QR holds only a link to the FairScans verify page, so any phone camera
            can scan it.
          </p>
          {brand && (
            <Link to={companyLink} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-dark hover:underline">
              View {brand.name} <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </Card>
      </div>

      {viewing && result && <PdfViewer blob={result.file.blob} filename={result.file.filename} onDownload={download} onClose={() => setViewing(false)} />}
    </>
  );
}
