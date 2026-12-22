import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, RadioTower } from "lucide-react";

import { Badge, Button, Spinner } from "../ui";
import TrafficTestModal from "./TrafficTestModal";

import { trafficTestsApi } from "../../api/Traffictestsapi";
import { RESULT_VARIANT, formatRate, rateVariant } from "./trafficData";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

const LEADERSHIP_ROLES = ["manager", "admin", "superAdmin"];

function Stat({ label, children }) {
  return (
    <div className="rounded-md border border-border bg-canvas px-3 py-2">
      <p className="text-[11px] text-ink-muted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink">{children}</p>
    </div>
  );
}

/**
 * Test-traffic tracker for one account or lead: every SMS test batch, its
 * delivery rate and verdict, plus an overall summary.
 * Pass exactly one of `accountId` / `leadId`.
 */
export default function TrafficTestsPanel({ accountId, leadId }) {
  const { currentUser } = useAuth();
  const toast = useToast();

  const owner = accountId ? { accountId } : { leadId };

  const [tests, setTests] = useState([]);
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  // `session` remounts the modal on every open so its form always starts fresh
  const [modal, setModal] = useState({ open: false, test: null, session: 0 });

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    trafficTestsApi
      .list(accountId ? { accountId } : { leadId })
      .then((result) => {
        if (cancelled) return;
        setTests(result.data || []);
        setSummary(result.summary);
      })
      .catch((err) => {
        if (cancelled) return;
        setTests([]);
        setSummary(null);
        toast.error(err?.response?.data?.message || "Could not load traffic tests.");
      })
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, leadId, refreshKey]);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  const openModal = (test = null) =>
    setModal((previous) => ({ open: true, test, session: previous.session + 1 }));

  const canDelete = (test) =>
    LEADERSHIP_ROLES.includes(currentUser?.role) || test.createdById === currentUser?.id;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Test traffic</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            SMS test batches, how much was delivered, and the verdict.
          </p>
        </div>

        <Button size="sm" leftIcon={<Plus size={15} />} onClick={() => openModal()}>
          Add test
        </Button>
      </div>

      {summary && summary.total > 0 && (
        <div className="grid grid-cols-2 gap-2 border-b border-border px-5 py-3 sm:grid-cols-4">
          <Stat label="Tests">{summary.total}</Stat>
          <Stat label="Passed / Failed">
            <span className="text-success-600">{summary.passed}</span>
            {" / "}
            <span className="text-danger-600">{summary.failed}</span>
          </Stat>
          <Stat label="SMS sent">{summary.smsSent.toLocaleString("en-IN")}</Stat>
          <Stat label="Overall delivery">
            <Badge size="sm" variant={rateVariant(summary.deliveryRate)}>
              {formatRate(summary.deliveryRate)}
            </Badge>
          </Stat>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-muted">
          <Spinner /> Loading tests...
        </div>
      ) : tests.length === 0 ? (
        <div className="py-10 text-center">
          <RadioTower size={24} className="mx-auto text-ink-muted" />
          <p className="mt-3 text-sm font-medium text-ink">No test traffic yet</p>
          <p className="mt-1 text-xs text-ink-muted">Add a test batch to start tracking delivery quality.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/60 text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-2.5 font-medium">Date</th>
                <th className="px-3 py-2.5 font-medium">Destination</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                <th className="px-3 py-2.5 text-right font-medium">Sent</th>
                <th className="px-3 py-2.5 text-right font-medium">Delivered</th>
                <th className="px-3 py-2.5 text-center font-medium">DLR</th>
                <th className="px-3 py-2.5 font-medium">Result</th>
                <th className="px-3 py-2.5 font-medium">By</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>

            <tbody>
              {tests.map((test) => (
                <tr
                  key={test.id}
                  onClick={() => openModal(test)}
                  className="cursor-pointer border-b border-border last:border-b-0 hover:bg-canvas/60"
                >
                  <td className="whitespace-nowrap px-5 py-2.5 text-ink-muted">{toDateInputValue(test.testDate)}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-ink">{test.destination}</p>
                    {test.notes && <p className="line-clamp-1 max-w-[240px] text-xs text-ink-muted">{test.notes}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-ink-muted">{test.trafficType}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{test.smsSent.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{test.smsDelivered.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2.5 text-center">
                    <Badge size="sm" variant={rateVariant(test.deliveryRate)}>
                      {formatRate(test.deliveryRate)}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge size="sm" variant={RESULT_VARIANT[test.result]}>
                      {test.result}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-muted">{test.createdBy?.name || "-"}</td>
                  <td className="px-3 py-2.5 text-ink-faint">
                    <Pencil size={14} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TrafficTestModal
        key={modal.session}
        isOpen={modal.open}
        onClose={() => setModal((previous) => ({ ...previous, open: false }))}
        test={modal.test}
        owner={owner}
        canDelete={modal.test ? canDelete(modal.test) : false}
        onSaved={reload}
      />
    </section>
  );
}
