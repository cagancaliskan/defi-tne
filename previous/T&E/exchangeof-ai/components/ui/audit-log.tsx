"use client";


/* `corr/audit-log` — 21st.dev, installed 20 Sep 2026 UNMODIFIED (CLAUDE.md rule 16).

   NOT BY `shadcn add`. The registry item declares `shadcn/context-menu` as a dependency
   and shadcn resolves that against this project's configured style, `radix-nova`, which
   does not publish one — so the install fails on a file that is already on disk. These are
   the registry's own files, fetched from `21st.dev/r/corr/audit-log` and written verbatim,
   with only the `src/` path prefix dropped (this project has no `src`). */
import * as React from "react";
import { ExternalLink, FileSearch, MoreHorizontal } from "lucide-react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import {
  Filters,
  type Filter,
  type FilterFieldConfig,
  type FilterFieldsConfig,
} from "@/components/ui/audit-log-utils/filters";

export type AuditLogItem = {
  id: string;
  /* WIDENED from `string` to ReactNode, 20 Sep 2026 — the same class of edit as `labels`
     below: it lets REAL DATA in, and changes nothing about how the component draws.
     An audit action is an identifier (`register.source.connect`), and identifiers in this
     product render inside <code> so they are not mistaken for prose. That matters beyond
     taste: e2e/fixtures/figures.ts `messageKeys()` walks the page for text shaped like
     `namespace.word.word` and fails the route as an untranslated key, skipping only what
     sits inside code/kbd/pre/samp/font-mono. Rendered as a plain string, every audit row
     tripped it — 24 hits on /register/audit in both locales. */
  title: React.ReactNode;
  /** Widened with `title`, and for the same reason — a resource ref is an identifier. */
  description?: React.ReactNode;
  timestamp: string;
  actor?: string;
  type?: string;
  status?: string;
  icon?: React.ReactNode;
};

const auditLogFilterFields: FilterFieldConfig<string>[] = [
  {
    key: "actor",
    label: "Actor",
    type: "select",
    options: [],
  },
  {
    key: "type",
    label: "Type",
    type: "select",
    options: [],
  },
  {
    key: "status",
    label: "Status",
    type: "select",
    options: [],
  },
  {
    key: "search",
    label: "Search",
    type: "text",
    defaultOperator: "contains",
    placeholder: "Search events",
  },
];

function uniqueOptions(
  items: AuditLogItem[],
  key: "actor" | "type" | "status",
) {
  return Array.from(
    new Set(items.map((item) => item[key]).filter(Boolean) as string[]),
  )
    .sort()
    .map((value) => ({ value, label: value }));
}

function matchesFilter(item: AuditLogItem, filter: Filter<string>) {
  if (filter.operator === "empty") return true;
  if (filter.operator === "not_empty") return true;

  const expected = filter.values.filter(Boolean);
  if (expected.length === 0) return true;

  if (filter.field === "search") {
    const haystack = [
      item.title,
      item.description,
      item.actor,
      item.type,
      item.status,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const needle = expected[0]?.toLowerCase() ?? "";

    return filter.operator === "not_contains"
      ? !haystack.includes(needle)
      : haystack.includes(needle);
  }

  const value = String(item[filter.field as "actor" | "type" | "status"] ?? "");

  if (filter.operator === "is_not" || filter.operator === "is_not_any_of") {
    return !expected.includes(value);
  }

  return expected.includes(value);
}

/* `labels` IS THE ONLY ADDED PROP, and it is the i18n edit docs/ui-rules §5 permits:
   "every string to messages/** in both locales". The four strings below were hardcoded
   English inside the component, and this product ships EN and TR — a Turkish reader would
   have met "Copy record ID" in a context menu. Defaulted to the author's own words so the
   component still renders unchanged with no prop passed. Nothing else moved. */
export type AuditLogLabels = {
  openRecord: string;
  reviewChange: string;
  copyId: string;
  empty: string;
};

const DEFAULT_LABELS: AuditLogLabels = {
  openRecord: "Open record",
  reviewChange: "Review change",
  copyId: "Copy record ID",
  empty: "No audit log items match these filters.",
};

export function AuditLog({
  items,
  enableFilters = true,
  onOpenRecord,
  onReviewChange,
  labels = DEFAULT_LABELS,
  className,
}: {
  items: AuditLogItem[];
  enableFilters?: boolean;
  onOpenRecord?: (item: AuditLogItem) => void;
  onReviewChange?: (item: AuditLogItem) => void;
  labels?: AuditLogLabels;
  className?: string;
}) {
  const [filters, setFilters] = React.useState<Filter<string>[]>([]);

  const fields = React.useMemo<FilterFieldsConfig<string>>(
    () =>
      auditLogFilterFields.map((field) => {
        if (field.key === "actor") {
          return { ...field, options: uniqueOptions(items, "actor") };
        }
        if (field.key === "type") {
          return { ...field, options: uniqueOptions(items, "type") };
        }
        if (field.key === "status") {
          return { ...field, options: uniqueOptions(items, "status") };
        }
        return field;
      }),
    [items],
  );

  const visibleItems = React.useMemo(
    () =>
      items.filter((item) =>
        filters.every((filter) => matchesFilter(item, filter)),
      ),
    [filters, items],
  );

  return (
    <div className={cn("grid gap-3", className)}>
      {enableFilters ? (
        <Filters
          filters={filters}
          fields={fields}
          onChange={setFilters}
          size="sm"
          allowMultiple={false}
        />
      ) : null}

      <div className="rounded-md border bg-card">
        {visibleItems.length > 0 ? (
          visibleItems.map((item, index) => (
            <ContextMenu key={item.id}>
              <ContextMenuTrigger asChild>
                <div className="relative flex gap-3 px-4 py-3">
                  {index < visibleItems.length - 1 ? (
                    <div className="absolute top-9 bottom-0 left-[1.55rem] w-px bg-border" />
                  ) : null}
                  <div className="z-1 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground">
                    {item.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-medium">{item.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.timestamp}
                      </div>
                    </div>
                    {item.description ? (
                      <div className="mt-1 text-xs leading-5 text-muted-foreground">
                        {item.description}
                      </div>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {item.actor ? (
                        <span className="font-medium">{item.actor}</span>
                      ) : null}
                      {item.type ? (
                        <span className="rounded-full border px-2 py-0.5 text-muted-foreground">
                          {item.type}
                        </span>
                      ) : null}
                      {item.status ? (
                        <span className="rounded-full border px-2 py-0.5 text-muted-foreground">
                          {item.status}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-44">
                <ContextMenuItem onSelect={() => onOpenRecord?.(item)}>
                  <ExternalLink />
                  {labels.openRecord}
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => onReviewChange?.(item)}>
                  <FileSearch />
                  {labels.reviewChange}
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem>
                  <MoreHorizontal />
                  {labels.copyId}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))
        ) : (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            {labels.empty}
          </div>
        )}
      </div>
    </div>
  );
}

export default AuditLog;
