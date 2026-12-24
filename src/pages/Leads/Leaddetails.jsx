import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRightCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RadioTower,
  RefreshCw,
  Route,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";

import { Button, Badge, Spinner } from "../../components/ui";
import Tabs from "../../components/ui/Tabs";
import ConfirmDialog from "../../components/ConfirmDialog";
import FollowUpModal from "../../components/FollowUpModal";
import EntityTaskTimeline from "../../components/tasks/EntityTaskTimeline";
import TrafficTestsPanel from "../../components/traffic/TrafficTestsPanel";
import LeadModal from "./LeadModal";

import { leadsApi } from "../../api/Leadsapi";
import { CONVERTIBLE_STATUSES, LEAD_STATUS_VARIANT } from "../../data/Leaddata";
import { useToast } from "../../context/toastContext";

const VALID_TABS = ["info", "followup", "timeline", "traffic"];

const EMPTY_PAGINATION = { page: 1, limit: 10, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false };

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const formatDateOnly = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function Detail({ label, value, icon: Icon, multiline = false, href }) {
  const empty = value === null || value === undefined || value === "";

  return (
    <div className="min-w-0 py-3">
      <p className="mb-1.5 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
        {Icon && <Icon size={14} />}
        {label}
      </p>

      {href && !empty ? (
        <a href={href} className="break-words text-sm font-medium text-primary-600 hover:underline">
          {value}
        </a>
      ) : (
        <p className={`break-words text-sm font-medium text-ink ${multiline ? "whitespace-pre-wrap leading-6" : ""}`}>
          {empty ? "Not provided" : value}
        </p>
      )}
    </div>
  );
}

function Section({ title, description, icon: Icon, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-start gap-3 border-b border-border px-5 py-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-ink-muted">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {description && <p className="mt-1 text-xs leading-5 text-ink-muted">{description}</p>}
        </div>
      </div>

      <div className="px-5 py-1">{children}</div>
    </section>
  );
}

const GRID = "grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0";

/** Everything about one lead: details, follow-up history, tasks and test traffic. */
export default function LeadDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { success, error } = useToast();

  // toast callbacks live in a ref so they never retrigger the fetch effects
  const toastRef = useRef({ success, error });
  useEffect(() => {
    toastRef.current = { success, error };
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab = VALID_TABS.includes(tabParam) ? tabParam : "info";

  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(searchParams.get("followup") === "1");
  const [confirmConvert, setConfirmConvert] = useState(false);
  const [isConverting, setIsConverting] = useState(false);

  const [history, setHistory] = useState([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPagination, setHistoryPagination] = useState(EMPTY_PAGINATION);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    setLead(null);
    setLoading(true);
    setHistory([]);
    setHistoryPage(1);
    setHistoryPagination(EMPTY_PAGINATION);
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    leadsApi
      .get(id)
      .then((result) => !cancelled && setLead(result?.data ?? result))
      .catch((err) => {
        if (cancelled) return;
        setLead(null);
        toastRef.current.error(err?.response?.data?.message || "Unable to load this lead.");
      })
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  // History is only fetched while its tab is open
  useEffect(() => {
    if (activeTab !== "followup") return undefined;

    let cancelled = false;
    setHistoryLoading(true);

    leadsApi
      .getFollowUpHistory(id, historyPage)
      .then((result) => {
        if (cancelled) return;
        setHistory(result?.data || []);
        setHistoryPagination(result?.pagination || { ...EMPTY_PAGINATION, page: historyPage });
      })
      .catch((err) => {
        if (cancelled) return;
        setHistory([]);
        toastRef.current.error(err?.response?.data?.message || "Failed to load follow-up history.");
      })
      .finally(() => !cancelled && setHistoryLoading(false));

    return () => {
      cancelled = true;
    };
  }, [id, historyPage, activeTab, refreshKey]);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  function handleTabChange(tabId) {
    setSearchParams({ tab: tabId }, { replace: true });
  }

  async function handleSaveLead(payload) {
    try {
      await leadsApi.update(lead.id, payload);
      setEditOpen(false);
      refresh();
      toastRef.current.success("Lead updated.");
    } catch (err) {
      toastRef.current.error(err?.response?.data?.message || "Failed to update lead.");
      throw err;
    }
  }

  async function handleSaveFollowUp(payload) {
    try {
      await leadsApi.followUp(lead.id, payload);
      toastRef.current.success("Follow-up updated.");
      refresh();
    } catch (err) {
      toastRef.current.error(err?.response?.data?.message || "Failed to update follow-up.");
      throw err;
    }
  }

  async function handleConvert() {
    setIsConverting(true);
    try {
      const account = await leadsApi.convert(lead.id);
      toastRef.current.success("Lead converted to an account.");
      navigate(account?.id ? `/accounts/${account.id}` : "/accounts", { replace: true });
    } catch (err) {
      toastRef.current.error(err?.response?.data?.message || "Could not convert this lead.");
      setConfirmConvert(false);
    } finally {
      setIsConverting(false);
    }
  }

  if (loading && !lead) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-ink-muted">
        <Spinner /> Loading lead details...
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-border bg-surface p-8 text-center">
        <UserPlus size={32} className="mx-auto mb-3 text-ink-muted" />
        <h1 className="text-lg font-semibold text-ink">Lead not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          This lead may have been converted, removed, or you may not have access.
        </p>
        <Button className="mt-5" variant="outline" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate("/leads")}>
          Back to leads
        </Button>
      </div>
    );
  }

  const followUpDay = lead.followUpDate ? new Date(lead.followUpDate).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "";
  const followUpOverdue = followUpDay && followUpDay < todayIST();
  const canConvert = CONVERTIBLE_STATUSES.includes(lead.status);

  const rangeStart = historyPagination.total === 0 ? 0 : (historyPage - 1) * historyPagination.limit + 1;
  const rangeEnd = Math.min(historyPage * historyPagination.limit, historyPagination.total);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 pb-8">
      <Link to="/leads" className="inline-flex w-fit items-center gap-2 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft size={16} />
        Leads
      </Link>

      {/* Header */}
      <header className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-border bg-canvas text-ink-muted">
              <UserPlus size={27} strokeWidth={1.7} />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-words text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  {lead.customerName || "Unnamed lead"}
                </h1>
                <Badge variant={LEAD_STATUS_VARIANT[lead.status] || "neutral"} dot>
                  {lead.status}
                </Badge>
                {lead.leadSource && <Badge variant="neutral">{lead.leadSource}</Badge>}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock size={14} />
                  Added {formatDate(lead.dateAdded || lead.createdAt)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserRound size={14} />
                  {lead.cyvoraAM?.name || "No company AM assigned"}
                </span>
              </div>

              {/* one-tap contact */}
              {(lead.phoneNumber || lead.email) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {lead.phoneNumber && (
                    <a
                      href={`tel:${lead.phoneNumber}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-ink hover:border-primary-300"
                    >
                      <Phone size={13} /> {lead.phoneNumber}
                    </a>
                  )}
                  {lead.email && (
                    <a
                      href={`mailto:${lead.email}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-ink hover:border-primary-300"
                    >
                      <Mail size={13} /> {lead.email}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" leftIcon={<RefreshCw size={15} />} onClick={refresh}>
              Refresh
            </Button>
            <Button variant="outline" leftIcon={<CalendarClock size={15} />} onClick={() => setFollowUpOpen(true)}>
              Update follow-up
            </Button>
            {canConvert && (
              <Button
                variant="outline"
                leftIcon={<ArrowRightCircle size={15} className="text-success-600" />}
                onClick={() => setConfirmConvert(true)}
              >
                Convert to account
              </Button>
            )}
            <Button leftIcon={<Pencil size={15} />} onClick={() => setEditOpen(true)}>
              Edit lead
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-border pt-5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Agreement", value: lead.agreementStatus || "Not set", icon: FileText },
            { label: "Payment terms", value: lead.payment || "Not set", icon: CheckCircle2 },
            { label: "Credit limit", value: lead.creditLimit ?? "Not set", icon: Users },
            {
              label: "Next follow-up",
              value: lead.followUpDate ? `${formatDateOnly(lead.followUpDate)}${followUpOverdue ? " (overdue)" : ""}` : "Not scheduled",
              icon: Clock3,
              danger: followUpOverdue,
            },
          ].map(({ label, value, icon: Icon, danger }) => (
            <div key={label} className="rounded-lg bg-canvas/70 p-3.5">
              <p className="text-xs text-ink-muted">{label}</p>
              <div className={`mt-2 flex items-center gap-2 text-sm font-semibold ${danger ? "text-danger-600" : "text-ink"}`}>
                <Icon size={16} className="shrink-0" />
                <span className="break-words">{value}</span>
              </div>
            </div>
          ))}
        </div>
      </header>

      {/* Tabs */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <Tabs
          key={id}
          defaultTabId={activeTab}
          onChange={handleTabChange}
          tabs={[
            {
              id: "info",
              label: "Lead Information",
              icon: Users,
              content: (
                <div className="space-y-5">
                  <Section title="Contact & ownership" description="Who this lead is and who handles it." icon={Users}>
                    <div className={GRID}>
                      <Detail label="Customer name" value={lead.customerName} icon={UserPlus} />
                      <Detail label="Company account manager" value={lead.cyvoraAM?.name} icon={UserRound} />
                      <Detail label="Client account manager" value={lead.clientAM} icon={Users} />
                      <Detail label="Email address" value={lead.email} icon={Mail} href={lead.email ? `mailto:${lead.email}` : undefined} />
                      <Detail label="Phone number" value={lead.phoneNumber} icon={Phone} href={lead.phoneNumber ? `tel:${lead.phoneNumber}` : undefined} />
                      <Detail label="Teams handle" value={lead.teamsHandle} icon={UserRound} />
                    </div>
                  </Section>

                  <Section title="Traffic & requirements" description="What they want to send and what was offered." icon={Route}>
                    <div className={GRID}>
                      <Detail label="Traffic" value={lead.traffic} icon={Route} multiline />
                      <Detail label="Routes" value={lead.theirRoutes} icon={MapPin} multiline />
                      <Detail label="Customer requirements" value={lead.theirRequirements} multiline />
                      <Detail label="Rates offered" value={lead.ratesOffered} multiline />
                      <Detail label="Route list / sheet details" value={lead.routeListOnSheets} multiline />
                      <Detail label="Deals in progress" value={lead.dealsInProgress} multiline />
                      <Detail label="Next step" value={lead.nextStep} icon={CheckCircle2} multiline />
                    </div>

                    {lead.statusNotes && (
                      <div className="border-t border-border py-3">
                        <Detail label="Status notes" value={lead.statusNotes} multiline />
                      </div>
                    )}
                  </Section>
                </div>
              ),
            },
            {
              id: "followup",
              label: "Follow-up",
              icon: CalendarClock,
              badge: historyPagination.total > 0 ? historyPagination.total : undefined,
              content: (
                <Section title="Follow-up history" description="Every follow-up date change, with its remark." icon={CalendarClock}>
                  {historyLoading ? (
                    <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-muted">
                      <Spinner /> Loading follow-up history...
                    </div>
                  ) : history.length > 0 ? (
                    <>
                      <ol className="max-h-[700px] divide-y divide-border overflow-y-auto">
                        {history.map((item) => (
                          <li key={item.id} className="py-4">
                            <div className="flex items-start gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas text-ink-muted">
                                <Clock3 size={16} />
                              </span>

                              <div className="min-w-0 flex-1">
                                <p className="text-xs text-ink-muted">Recorded {formatDate(item.updatedAt)}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                                  <span className="text-ink-muted">{formatDate(item.previousDate)}</span>
                                  <span className="text-ink-muted">→</span>
                                  <span className="font-semibold text-ink">{formatDate(item.newDate)}</span>
                                </div>
                                <div className="mt-2 rounded-lg bg-canvas/70 p-3">
                                  <p className="text-xs font-medium text-ink-muted">Remark</p>
                                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-ink">
                                    {item.remark || "No remark provided."}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ol>

                      <div className="flex flex-col gap-3 border-t border-border py-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-ink-muted">
                          Showing {rangeStart}–{rangeEnd} of {historyPagination.total} follow-ups
                        </p>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={historyLoading || !historyPagination.hasPreviousPage}
                            onClick={() => setHistoryPage((page) => Math.max(1, page - 1))}
                          >
                            Previous
                          </Button>
                          <span className="min-w-[80px] text-center text-xs text-ink-muted">
                            Page {historyPage} of {historyPagination.totalPages || 1}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={historyLoading || !historyPagination.hasNextPage}
                            onClick={() => setHistoryPage((page) => page + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-10 text-center">
                      <CalendarClock size={24} className="mx-auto text-ink-muted" />
                      <p className="mt-3 text-sm font-medium text-ink">No follow-up history yet</p>
                      <p className="mt-1 text-xs text-ink-muted">Follow-up date changes and remarks will appear here.</p>
                    </div>
                  )}
                </Section>
              ),
            },
            {
              id: "timeline",
              label: "Tasks",
              icon: ClipboardList,
              content: <EntityTaskTimeline leadId={id} entityName={lead.customerName} />,
            },
            {
              id: "traffic",
              label: "Test Traffic",
              icon: RadioTower,
              content: <TrafficTestsPanel leadId={id} />,
            },
          ]}
        />
      </div>

      <LeadModal isOpen={editOpen} onClose={() => setEditOpen(false)} mode="edit" lead={lead} onSave={handleSaveLead} />

      <FollowUpModal
        isOpen={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        entity={lead}
        onSave={handleSaveFollowUp}
      />

      <ConfirmDialog
        isOpen={confirmConvert}
        onClose={() => !isConverting && setConfirmConvert(false)}
        onConfirm={handleConvert}
        title="Convert to Account?"
        message={`"${lead.customerName}" will be moved out of Leads and created as a new Account, with its tasks, follow-up history and test traffic.`}
        confirmLabel={isConverting ? "Converting..." : "Convert"}
      />
    </div>
  );
}