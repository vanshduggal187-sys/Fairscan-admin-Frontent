import { Construction } from "lucide-react";

/** Says plainly that the form is ready but the backend route it needs is not deployed yet. */
export function MissingEndpointNotice({ endpoint, what }: { endpoint: string; what: string }) {
  return (
    <div role="status" className="flex gap-3 rounded-xl border border-info/30 bg-info-bg p-3 text-sm text-info">
      <Construction className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">The backend can't {what} yet.</p>
        <p className="mt-0.5 text-[13px]">
          This screen is ready and sends <code className="rounded bg-white/60 px-1 font-mono text-xs">{endpoint}</code>. It will work as soon as
          that endpoint is deployed (see docs/admin-api-contract.md).
        </p>
      </div>
    </div>
  );
}
