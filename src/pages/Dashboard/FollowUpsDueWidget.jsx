import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, CalendarClock, UserPlus } from "lucide-react";

import { Badge, Spinner } from "../../components/ui";
import { followUpsApi } from "../../api/Followupsapi";
import { LEAD_STATUS_VARIANT } from "../../data/Leaddata";

const IST_DAY = (value) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function dueLabel(item) {
  if (!item.overdue) {
    const time = new Date(item.followUpDate).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
    return `Today, ${time}`;
  }

  const days = Math.round((Date.parse(IST_DAY(new Date())) - Date.parse(IST_DAY(item.followUpDate))) / 86400000);
  return days <= 1 ? "Overdue · yesterday" : `Overdue · ${days} days`;
}

/**
 * "Who do I need to follow up today" - leads and live accounts whose follow-up
 * date is today or already past, oldest first. Each row opens that record's
 * follow-up tab (for leads, with the update form ready).
 *
 * `refreshKey` - change it to refetch.
 */
export default function FollowUpsDueWidget({ refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    followUpsApi
      .due()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <CalendarClock size={17} className="shrink-0 text-primary-600" />
          <h2 className="font-semibold text-ink">Follow-ups due</h2>
        </div>

        {data && data.total > 0 && (
          <p className="text-xs text-ink-muted">
            <span className="font-medium text-ink">{data.total}</span> due ·{" "}
            <span className="font-medium text-danger-600">{data.overdue}</span> overdue
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-3 px-5 py-6 text-sm text-ink-muted">
          <Spinner /> Loading...
        </div>
      ) : failed || !data ? (
        <p className="px-5 py-6 text-center text-sm text-ink-muted">Couldn&apos;t load follow-ups.</p>
      ) : data.items.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-ink-muted">Nothing due - you&apos;re all caught up. 🎉</p>
      ) : (
        <ul className="max-h-[300px] divide-y divide-border overflow-y-auto">
          {data.items.map((item) => {
            const isLead = item.type === "lead";
            const to = isLead
              ? `/leads/${item.id}?tab=followup&followup=1`
              : `/accounts/${item.id}?tab=followup`;
            const Icon = isLead ? UserPlus : Building2;

            return (
              <li key={`${item.type}-${item.id}`}>
                <Link to={to} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas/60">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas text-ink-muted">
                    <Icon size={15} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.customerName}</span>
                    <span className="block truncate text-xs text-ink-muted">
                      {isLead ? "Lead" : "Account"} · {item.cyvoraAM?.name || "Unassigned"}
                    </span>
                  </span>

                  {isLead && (
                    <Badge size="sm" variant={LEAD_STATUS_VARIANT[item.status] || "neutral"}>
                      {item.status}
                    </Badge>
                  )}

                  <span
                    className={`shrink-0 text-xs ${item.overdue ? "font-semibold text-danger-600" : "text-ink-muted"}`}
                  >
                    {dueLabel(item)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}