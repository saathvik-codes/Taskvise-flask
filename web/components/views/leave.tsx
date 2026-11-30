"use client";
import Link from "next/link";
import { useState } from "react";
import { api, when } from "@/lib/api";
import { Badge, Field, Loading, Msg, Page, Panel, Strip, Table, useApi } from "@/components/kit";
import { useRole } from "./common";

type Req = { id: string; employee_id: string; employee_name: string; employee_role: string; type: string; start_date: string; end_date: string; days: number; reason: string; status: string; approver_name: string; decided_by_name: string; decision_note?: string; applied_at: string };
type Mine = { requests: Req[]; approver: { id: string; name: string; role: string } | null; summary: { pending: number; approvedDays: number } };
const label = (s: string) => String(s || "").replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
const ROLE: Record<string, string> = { teamlead: "team lead", manager: "manager", hr: "HR", admin: "admin", employee: "employee" };
const blank = { type: "casual", startDate: "", endDate: "", reason: "" };

export function LeaveSnapshot() {
  const { data } = useApi<Mine>("/api/leave/mine");
  const role = useRole();
  if (!data) return null;
  return (
    <Panel title="Leave" actions={<Link className="dx-btn dx-ghost min-h-8" href={`/${role}/leave`}>Request or view</Link>}>
      <p className="text-sm text-muted">
        {data.approver ? <>Your requests go to <b className="text-ink">{data.approver.name}</b> ({ROLE[data.approver.role] || data.approver.role}). </> : "Nobody is set up to approve your leave yet. "}
        {data.summary.pending ? `${data.summary.pending} waiting for a decision. ` : "Nothing is waiting. "}
        {data.summary.approvedDays} approved days this year.
      </p>
    </Panel>
  );
}

export function LeaveView() {
  const role = useRole();
  const mine = useApi<Mine>("/api/leave/mine");
  const inbox = useApi<{ requests: Req[]; counts: { pending: number } }>("/api/leave/inbox");
  const [f, setF] = useState(blank);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (mine.loading || inbox.loading) return <Loading />;
  const m = mine.data;
  const canRequest = role !== "admin";
  const canDecide = role !== "employee";
  const waiting = (inbox.data?.requests || []).filter((r) => r.status === "pending");
  const decided = (inbox.data?.requests || []).filter((r) => r.status !== "pending");

  async function apply(ev: React.FormEvent) {
    ev.preventDefault(); setMsg(null); setBusy(true);
    try {
      const r = await api<{ approver: string }>("/api/leave/request", { body: f });
      setF(blank); setMsg({ ok: true, text: `Sent to ${r.approver} for approval.` }); mine.reload();
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not send the request" }); }
    finally { setBusy(false); }
  }
  async function decide(id: string, status: "approved" | "rejected") {
    try { await api("/api/leave/decide", { body: { id, status, note } }); setNote(""); inbox.reload(); mine.reload(); }
    catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not save the decision" }); }
  }
  async function cancel(id: string) { try { await api("/api/leave/cancel", { body: { id } }); mine.reload(); } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not withdraw" }); } }

  return (
    <Page title="Leave" subtitle={canRequest ? (m?.approver ? `Your requests go to ${m.approver.name}, your ${ROLE[m.approver.role] || m.approver.role}.` : "Nobody above you can approve leave yet. Ask your admin to set up your reporting line.") : "You approve leave for the people who report to you."}>
      {msg && <Msg ok={msg.ok}>{msg.text}</Msg>}
      {canRequest && <Strip items={[["Waiting", m?.summary.pending ?? 0], ["Approved days this year", m?.summary.approvedDays ?? 0], ["Requests", m?.requests.length ?? 0], canDecide ? ["To decide", waiting.length] : ["Approver", m?.approver?.name || "None"]]} />}

      {canDecide && (
        <Panel title={`Waiting for your decision (${waiting.length})`} pad={false}
          actions={<input className="dx-input w-56" aria-label="Note for the person (optional)" placeholder="Optional note for the person" value={note} onChange={(e) => setNote(e.target.value)} />}>
          <Table rows={waiting} empty="Nothing is waiting for you." art="tv-empty-leave" cols={[
            { head: "Person", cell: (r) => <span><b>{r.employee_name}</b><span className="block text-xs capitalize text-muted">{ROLE[r.employee_role] || r.employee_role}</span></span> },
            { head: "Type", cell: (r) => label(r.type) },
            { head: "Dates", cell: (r) => <span>{when(r.start_date)} to {when(r.end_date)}<span className="block text-xs text-muted">{r.days} day{r.days === 1 ? "" : "s"}</span></span> },
            { head: "Reason", cell: (r) => <span className="text-muted">{r.reason}</span> },
            { head: "Decision", cell: (r) => <span className="flex gap-1.5"><button className="dx-btn dx-primary min-h-8" onClick={() => decide(r.id, "approved")}>Approve</button><button className="dx-btn dx-danger min-h-8" onClick={() => decide(r.id, "rejected")}>Reject</button></span> },
          ]} />
        </Panel>
      )}

      {canRequest && (
        <Panel title="Request leave">
          <form onSubmit={apply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Type"><select className="dx-input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{["casual", "sick", "annual", "unpaid", "maternity", "paternity", "other"].map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></Field>
            <Field label="From"><input className="dx-input" type="date" required value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
            <Field label="To"><input className="dx-input" type="date" required min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
            <div className="flex items-end"><button className="dx-btn dx-primary w-full" disabled={busy || !m?.approver}>{busy ? "Sending" : "Send request"}</button></div>
            <div className="sm:col-span-2 lg:col-span-4"><Field label="Reason"><input className="dx-input" required value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="A short reason for the person approving" /></Field></div>
          </form>
        </Panel>
      )}

      {canRequest && (
        <Panel title="My requests" pad={false}>
          <Table rows={m?.requests || []} empty="You have not asked for any leave yet." art="tv-empty-leave" cols={[
            { head: "Type", cell: (r) => label(r.type) },
            { head: "Dates", cell: (r) => <span>{when(r.start_date)} to {when(r.end_date)}<span className="block text-xs text-muted">{r.days} day{r.days === 1 ? "" : "s"}</span></span> },
            { head: "Goes to", cell: (r) => r.approver_name },
            { head: "Status", cell: (r) => <span><Badge>{r.status}</Badge>{r.decided_by_name && <span className="block text-xs text-muted">by {r.decided_by_name}</span>}{r.decision_note && <span className="block text-xs text-muted">{r.decision_note}</span>}</span> },
            { head: "", cell: (r) => r.status === "pending" ? <button className="dx-btn dx-ghost min-h-8" onClick={() => cancel(r.id)}>Withdraw</button> : null },
          ]} />
        </Panel>
      )}

      {canDecide && decided.length > 0 && (
        <Panel title="Decided" pad={false}>
          <Table rows={decided} empty="" cols={[
            { head: "Person", cell: (r) => <b>{r.employee_name}</b> }, { head: "Type", cell: (r) => label(r.type) },
            { head: "Dates", cell: (r) => <span>{when(r.start_date)} to {when(r.end_date)}</span> }, { head: "Status", cell: (r) => <Badge>{r.status}</Badge> },
            { head: "Decided by", cell: (r) => r.decided_by_name || "-" },
          ]} />
        </Panel>
      )}
    </Page>
  );
}
