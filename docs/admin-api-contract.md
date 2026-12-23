# Admin API: endpoints the admin panel needs

The admin panel has screens to onboard brands, invite customer users, add products and batches, generate QR labels and
handle fraud alerts. **Live in the backend:** batches and QR generation (sections 4 and 5). **Proposed, still to build:**
sections 1 to 3, and changing an alert's status (section 6).
Until those are deployed, the screen that needs one shows which endpoint is missing.

The client code is in `src/lib/catalog.ts`.

## General rules

- **Base path:** all paths are under `/api/v1`, use the `Authorization: Bearer <access token>` header, and return the
  usual error envelope `{"error": {"code", "message", "fields?"}}`.
- **Field names:** columns follow `docs/design/FairScan_Data_Model.xlsx` (v1.8) in the backend repo. One exception:
  `name` is `brand_name` / `product_name`, as the live `GET /admin/companies` endpoints already return it.
- **Roles:**
  - Writes (POST): `SUPER_ADMIN` and `OPERATIONS` only. Any other role gets `403 FORBIDDEN`.
  - Reads: every active admin.
- **Validation errors:** `422 VALIDATION_ERROR` with `fields: {"<field>": "<message>"}`. The forms show each message
  under the field it belongs to.
- **Unknown parents:** a missing brand returns `404 BRAND_NOT_FOUND`, a missing product `404 PRODUCT_NOT_FOUND`. A
  soft-deleted row counts as missing.
- **Responses:** each POST returns `201` with the created row, in the same shape the matching list endpoint returns.
- **Audit:** please write an audit-log row for every create.

The panel treats `404 NOT_FOUND` (no route) and `405` as "endpoint not deployed yet". Domain 404s must use the codes
above, not `NOT_FOUND`.

## 1. Create a brand (customer)

`POST /admin/companies`

```json
{
  "brand_code": "KGSPICE",
  "name": "Kesari Grove Spices",
  "support_email": "support@kesarigrove.example",
  "support_phone": "+91-22-4000-0102",
  "status": "ACTIVE"
}
```

| Field | Rule |
|---|---|
| `brand_code` | Required. Matches `^[A-Z0-9][A-Z0-9-]*$`. The panel limits it to 24 characters so the default serial prefix `<code>-YYMM-` fits in 30. Unique among live brands; a duplicate returns `409 BRAND_CODE_TAKEN` |
| `name` | Required, at most 200 characters (`brands.brand_name`) |
| `support_email` | Optional, at most 320 characters, an email address |
| `support_phone` | Optional, at most 30 characters |
| `status` | `ACTIVE` (default) or `INACTIVE`. `SUSPENDED` is not allowed on create |

Returns `201` with a `Company`, the same shape as `GET /admin/companies/{brand_id}`. Its counts start at zero.

## 2. Customer users

### Invite a user

`POST /admin/companies/{brand_id}/users`

```json
{ "full_name": "Asha Verma", "email": "asha@kesarigrove.example", "phone": "+919876543210",
  "designation": "Quality Manager", "role": "CUSTOMER_ADMIN" }
```

| Field | Rule |
|---|---|
| `full_name` | Required, at most 200 characters |
| `email` | Required, at most 320 characters. Store it lowercased. Unique among live customer users; a duplicate returns `409 EMAIL_TAKEN` |
| `phone` | Optional, at most 30 characters |
| `designation` | Optional, at most 100 characters |
| `role` | `CUSTOMER_ADMIN`, `CUSTOMER_MANAGER` or `CUSTOMER_VIEWER` |

The row is created with status `INVITED` and `invited_by` set to the calling admin. Sending the invite email is up to the
backend.

Returns `201` with:

```json
{ "customer_user_id": "…", "brand_id": "…", "full_name": "…", "email": "…", "phone": null, "designation": null,
  "role": "CUSTOMER_ADMIN", "status": "INVITED", "last_login_at": null, "created_at": "2026-12-19T10:00:00Z" }
```

### List users

`GET /admin/companies/{brand_id}/users?limit=15&cursor=…` (the admin panel shows 15 per page)

Returns `{"items": [CustomerUser], "next_cursor": string | null}`.

## 3. Create a product

`POST /admin/companies/{brand_id}/products`

```json
{ "sku": "KG-SAF-1G", "name": "Kashmiri Saffron 1 g", "category": "Spices",
  "description": "Grade A1 Mongra saffron", "image_url": "https://cdn.example/saffron.jpg",
  "attributes": { "net_weight": "1 g", "origin": "Pampore" }, "status": "ACTIVE" }
```

| Field | Rule |
|---|---|
| `sku` | Required, at most 100 characters. Unique per brand; a duplicate returns `409 SKU_TAKEN` |
| `name` | Required, at most 300 characters (`products.product_name`) |
| `category` | Optional, at most 100 characters |
| `description` | Optional |
| `image_url` | Optional, `https://` only |
| `attributes` | Object of string to string, stored in `products.attributes` (jsonb). May be `{}` |
| `status` | `ACTIVE` (default) or `INACTIVE` |

Returns `201` with a `CompanyProduct`, the same shape as an item of `GET /admin/companies/{brand_id}/products`. Its
counts start at zero.

## 4. Product batches (live)

Requests, responses and errors:
[FairScan Companies API, "Batches: list and add"](https://claude.ai/artifact/S1j576RdaHFmCjfFWYvfjg).

- The batch picker calls `GET /admin/companies/{brand_id}/products/{product_id}/batches?limit=100` and follows `next_cursor`.
- An expired batch keeps the status `ACTIVE`, so the picker also compares `expiry_date` with today in Asia/Kolkata, the
  backend's default `EXPIRY_TIMEZONE`. If that setting changes, change `expiryToday` in `src/lib/catalog.ts` too.
- **Add batch** calls `POST` on the same path. A batch can't be edited or deleted yet.

How the panel handles each error (messages come from `batchErrorMessage` in `src/lib/catalog.ts`):

| Status | `error.code` | What the admin sees |
|---|---|---|
| 401 | `INVALID_ACCESS_TOKEN` | The token is refreshed once and the request sent again; if that fails too, the sign-in page. |
| 403 | `ROLE_NOT_ALLOWED` | "Your role can't add batches. Ask a Super Admin or Operations admin." No Retry button. |
| 404 | `BRAND_NOT_FOUND`, `PRODUCT_NOT_FOUND` | Says which one wasn't found and to reload the page. |
| 409 | `BATCH_NUMBER_TAKEN` | Shown under the Batch number field. |
| 422 | `VALIDATION_ERROR` | Each `error.fields` message under its field; any field the form doesn't have, at the top. |
| 422 | `INVALID_CURSOR` | The list starts again from page 1 once; if it fails again, a message and Retry. |
| 503 | `SERVICE_BUSY`, `SERVICE_UNAVAILABLE` | A list waits and retries by itself when `Retry-After` is 10 s or less (at most twice). Otherwise, and always for Add batch, "Try again in N seconds." |
| — | network failure | "Can't reach the FairScan server" with Retry. |

A product with no batches (200, empty `items`) shows "This product has no batches yet" and a link to add one. When every
batch is expired, recalled or closed, the page says so and links to add a new batch.

## 5. QR generation (live)

Requests, responses and errors: the same document, "QR code PDFs: view and download".

- **Generate QR codes** calls `POST /admin/code-jobs/view` and opens the PDF in the page.
- **Download QR codes** calls `POST /admin/code-jobs/download` and saves the PDF.
- Every call makes new labels, so viewing and then downloading reuses the PDF the page already has.
- Each click sends a new `Idempotency-Key`. If the answer was lost (network or server fault), asking for the same labels
  again sends the same key, so they can't be made twice.
- The panel then calls `GET /admin/code-jobs/{X-Job-Id}` to show the serial range.

## 6. Change a suspicious report's status (proposed)

On the Suspicious Reports page each row has a Status dropdown with **Open**, **Acknowledged** and **Resolved**.
Choosing one sends this request. Dismissed is no longer offered. Older alerts that are already `DISMISSED` still show
that status, and an admin can move them to one of the three.

The client code is in `src/lib/alerts.ts`.

### Request

`PATCH /api/v1/admin/alerts/{alert_id}`

```http
PATCH /api/v1/admin/alerts/7c9e6679-7425-40de-944b-e07fc1f90ae7
Authorization: Bearer <access token>
Content-Type: application/json

{ "status": "ACKNOWLEDGED" }
```

| Field | Type | Rules |
| --- | --- | --- |
| `alert_id` (path) | UUID | `fraud_alerts.alert_id` |
| `status` (body) | string | Required. One of `OPEN`, `ACKNOWLEDGED`, `RESOLVED` |

Any of the three can follow any other: an admin may reopen a resolved alert. Unknown body fields are rejected
with 422.

### Response: `200 OK`

The updated alert, in the same shape as one item of `GET /admin/alerts`:

```json
{
  "alert_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "alert_type": "DUPLICATE_SCAN",
  "severity": "MEDIUM",
  "status": "ACKNOWLEDGED",
  "title": "Code KGSPICE-2612-0000000083 scanned again (scan #3)",
  "details": { "scan_count": 3 },
  "brand_id": "d0c0a000-0000-4000-8000-000000000101",
  "code_id": "1f0e4c1a-5b7e-4f7e-9a51-3a6a0c2f9b11",
  "scan_id": 1480,
  "created_at": "2026-12-18T19:54:35Z",
  "updated_at": "2026-12-23T10:02:11Z"
}
```

- **Same status again:** return `200` with the alert unchanged. Don't change `updated_at` and don't write an
  audit row.
- **`Cache-Control: no-store`**, as on `GET /admin/alerts`.

### Errors

The usual envelope: `{"error": {"code", "message", "fields?"}}`. The panel shows `message` under the dropdown and puts
the old status back.

| Status | `code` | When |
| --- | --- | --- |
| 401 | `INVALID_ACCESS_TOKEN` | No token, or it has expired. The panel refreshes it once and tries again. |
| 403 | `ROLE_NOT_ALLOWED` | The admin is a `VIEWER`, or is disabled. Only `SUPER_ADMIN`, `OPERATIONS` and `SUPPORT` may change status. |
| 404 | `ALERT_NOT_FOUND` | No alert has this id. Use this for a malformed id too, not FastAPI's 422. |
| 422 | `VALIDATION_ERROR` | `status` is missing, isn't one of the three (including `DISMISSED`), or the body has other fields. `fields` names `status`. |
| 429 | `RATE_LIMITED` | The admin rate limit was hit. Send `Retry-After` (seconds). |
| 503 | `SERVICE_BUSY` / `SERVICE_UNAVAILABLE` | The database is busy or down. Send `Retry-After`. |

`404 ALERT_NOT_FOUND` must not use the code `NOT_FOUND`. The panel reads `404 NOT_FOUND` and `405` as "this endpoint
isn't deployed yet" and says "The server can't change alert status yet."

### What the backend should do

- `UPDATE public.fraud_alerts SET status = :status WHERE alert_id = :alert_id RETURNING ...`. The trigger
  `trg_fraud_alerts_updated_at` sets `updated_at`. If two admins change the same alert, the last change wins.
- Write one `audit_logs` row in the same transaction:

  | Column | Value |
  | --- | --- |
  | `actor_type` | `PLATFORM_ADMIN` |
  | `actor_id` | the admin's id |
  | `brand_id` | the alert's `brand_id` (may be NULL) |
  | `action` | `ALERT_STATUS_CHANGED` |
  | `entity_type` | `fraud_alert` |
  | `entity_id` | the alert id |
  | `old_values` | `{"status": "OPEN"}` |
  | `new_values` | `{"status": "ACKNOWLEDGED"}` |
  | `ip_address`, `request_id` | from the request |

- CORS already allows `PATCH` (`app/main.py`), so the panel needs no other server change.
- Optional, not used by the panel yet: an optional `resolution_notes` field (the column exists) could be added later
  for a note on resolving.
