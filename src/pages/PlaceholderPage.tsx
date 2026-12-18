import type { LucideIcon } from "lucide-react";
import { Card, IconTile } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";

/** A section whose screen is not built yet: keeps the navigation complete. */
export function PlaceholderPage({
  eyebrow,
  title,
  description,
  icon: Icon,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <Card className="flex flex-col items-center gap-3 px-6 py-20 text-center">
        <IconTile className="h-14 w-14">
          <Icon className="h-7 w-7" strokeWidth={1.6} />
        </IconTile>
        <h2 className="text-lg font-bold text-text">Coming soon</h2>
        <p className="max-w-md text-sm text-text-muted">
          This section is part of the admin panel layout. Its screen will be connected once the matching FairScan API
          endpoints are available.
        </p>
      </Card>
    </>
  );
}
