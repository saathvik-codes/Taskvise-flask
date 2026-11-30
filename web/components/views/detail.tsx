"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { when } from "@/lib/api";
import { Avatar, Badge, Bar, Empty, Loading, Msg, Page, Panel, Strip, Table, useApi } from "@/components/kit";

const arr = (x: any): any[] => (Array.isArray(x) ? x : []);
const label = (s: string) => String(s).replace(/[-_]/g, " ");

// Grouped weekly bars: created, due and completed tasks per week
function Weekly({ data }: { data: { week: string; created: number; due: number; completed: number }[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.created, d.due, d.completed]));
  if (!data.some((d) => d.created || d.due || d.completed)) return <Empty text="No task activity in the last eight weeks." art="tv-empty-analytics" />;
  return (
    <div>
      <div className="flex h-36 items-end gap-2" role="img" aria-label="Tasks created, due and completed per week">
        {data.map((d) => (
          <div key={d.week} className="flex flex-1 items-end justify-center gap-0.5" title={`Week of ${when(d.week)}: ${d.created} created, ${d.due} due, ${d.completed} completed`}>
            {[["created", "#cbd5e1", d.created], ["due", "#fdba74", d.due], ["completed", "#ea580c", d.completed]].map(([k, c, v]) => <span key={String(k)} className="w-full max-w-3 rounded-t" style={{ height: `${Math.max(3, (Number(v) / max) * 100)}%`, background: String(c) }} />)}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted">{data.map((d) => <span key={d.week} className="flex-1 text-center">{new Date(d.week).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>)}</div>
      <div className="mt-3 flex gap-4 text-xs text-muted"><span><i className="mr-1 inline-block size-2 rounded-sm bg-[#cbd5e1]" />Created</span><span><i className="mr-1 inline-block size-2 rounded-sm bg-[#fdba74]" />Due</span><span><i className="mr-1 inline-block size-2 rounded-sm bg-orange" />Completed</span></div>
    </div>
  );
}

function Mix({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data || {}).filter(([, v]) => v > 0);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) return <p className="text-sm text-muted">Nothing yet.</p>;
  return <ul className="grid gap-2.5">{entries.map(([k, v]) => <li key={k} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-sm capitalize"><span>{label(k)}</span><Bar value={(v / total) * 100} /><b className="text-right">{v}</b></li>)}</ul>;
}

const hours = (m: any) => `${m.trackedHours} / ${m.estimatedHours}h`;

export function PersonDetail() {
  const { role, id } = useParams<{ role: string; id: string }>();
  const { data: d, loading, error } = useApi<any>(`/api/insights/employee/${id}`);
  if (loading) return <Loading />;
  if (error || !d) return <Page title="Person"><Msg>{error || "Not found"}</Msg><Link className="dx-btn dx-ghost w-fit" href={`/${role}`}>Back</Link></Page>;
  const p = d.profile, m = d.metrics;
  const skills = String(p.skills || "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <Page title={p.name} subtitle={[p.position, p.department].filter(Boolean).join(" · ")}
      actions={<Link className="dx-btn dx-ghost" href={`/${role}/${role === "admin" ? "employees" : "team"}`}>Back to {role === "admin" ? "employees" : "team"}</Link>}>
      <Panel>
        <div className="grid gap-5 md:grid-cols-[auto_1fr_1fr]">
          <div className="flex items-start gap-3"><Avatar name={p.name} /><div><Badge>{d.role}</Badge><p className="mt-1 text-xs text-muted">Joined {when(p.join_date) || "-"}</p></div></div>
          <dl className="grid gap-2 text-sm">
            <div><dt className="text-xs text-muted">Email</dt><dd className="break-all">{p.email}</dd></div>
            <div><dt className="text-xs text-muted">Phone</dt><dd>{p.phone || "-"}</dd></div>
            <div><dt className="text-xs text-muted">Location</dt><dd>{p.location || "-"}</dd></div>
          </dl>
          <dl className="grid gap-2 text-sm">
            <div><dt className="text-xs text-muted">Company</dt><dd>{p.company}</dd></div>
            <div><dt className="text-xs text-muted">Reports to</dt><dd>{[d.reportsTo.manager, d.reportsTo.teamLead].filter(Boolean).join(", ") || "-"}{d.reportsTo.team ? ` · ${d.reportsTo.team}` : ""}</dd></div>
            <div><dt className="text-xs text-muted">Last sign-in</dt><dd>{when(p.last_login) || "Not yet"}</dd></div>
          </dl>
        </div>
        {skills.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">{skills.map((s) => <span key={s} className="rounded-md bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange-dark">{s}</span>)}</div>}
      </Panel>

      <Strip items={[["Completion rate", `${m.completionRate}%`], ["Open tasks", m.total - m.completed], ["Overdue", m.overdue], ["Hours tracked", hours(m)]]} />
      <Strip items={[["On-budget finishes", m.onBudgetRate == null ? "n/a" : `${m.onBudgetRate}%`], ["Average progress", `${m.avgProgress}%`], ["Time used vs estimate", m.utilisation == null ? "n/a" : `${m.utilisation}%`], ["Approved leave", `${d.leave.approvedDays} days`]]} />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Weekly activity"><Weekly data={d.weekly} /></Panel>
        <div className="grid content-start gap-5">
          <Panel title="Tasks by status"><Mix data={m.byStatus} /></Panel>
          <Panel title="Tasks by priority"><Mix data={m.byPriority} /></Panel>
        </div>
      </div>

      <Panel title={`Tasks (${arr(d.tasks).length})`} pad={false}>
        <Table rows={arr(d.tasks)} empty="No tasks assigned." art="tv-empty-tasks" cols={[
          { head: "Task", cell: (t) => <b>{t.title}</b> }, { head: "Priority", cell: (t) => <Badge>{t.priority || "medium"}</Badge> },
          { head: "Status", cell: (t) => <Badge>{String(t.status)}</Badge> }, { head: "Progress", cell: (t) => <Bar value={Number(t.progress || 0)} /> },
          { head: "Hours", cell: (t) => `${t.actual_hours || 0} / ${t.estimated_hours || "?"}` }, { head: "Due", cell: (t) => <span className="whitespace-nowrap text-muted">{when(t.due_date)}</span> },
        ]} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Projects" pad={false}>
          <Table rows={arr(d.projects)} empty="Not on any project." art="tv-empty-projects" cols={[
            { head: "Project", cell: (r) => <Link className="font-semibold hover:text-orange" href={`/${role}/projects/${r.id}`}>{r.name}</Link> },
            { head: "Status", cell: (r) => <Badge>{String(r.status || "active")}</Badge> }, { head: "Progress", cell: (r) => <Bar value={Number(r.progress || 0)} /> },
          ]} />
        </Panel>
        <Panel title="Recent activity">
          {arr(d.activity).length ? <ul className="grid gap-3">{arr(d.activity).map((a) => <li key={a.id} className="text-sm"><b>{a.title}</b><span className="block text-muted">{a.message}</span><span className="text-xs text-muted">{when(a.created_at)}</span></li>)}</ul> : <Empty text="No activity yet." art="tv-empty-notifications" />}
        </Panel>
      </div>
    </Page>
  );
}

export function ProjectDetail() {
  const { role, id } = useParams<{ role: string; id: string }>();
  const { data: d, loading, error } = useApi<any>(`/api/insights/project/${id}`);
  if (loading) return <Loading />;
  if (error || !d) return <Page title="Project"><Msg>{error || "Not found"}</Msg><Link className="dx-btn dx-ghost w-fit" href={`/${role}/projects`}>Back</Link></Page>;
  const p = d.project, m = d.metrics;
  const late = d.daysLeft != null && d.daysLeft < 0 && String(p.status).toLowerCase() !== "completed";
  return (
    <Page title={p.name} subtitle={p.description || ""} actions={<Link className="dx-btn dx-ghost" href={`/${role}/projects`}>Back to projects</Link>}>
      <Panel>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div><p className="text-xs text-muted">Status</p><Badge>{String(p.status || "active")}</Badge></div>
          <div><p className="text-xs text-muted">Owner</p><b>{d.owner || "-"}</b></div>
          <div><p className="text-xs text-muted">Dates</p><b>{when(p.start_date) || "-"} to {when(p.end_date) || "-"}</b></div>
          <div><p className="text-xs text-muted">Schedule</p><b className={late ? "text-red-700" : ""}>{d.daysLeft == null ? "-" : late ? `${Math.abs(d.daysLeft)} days overdue` : `${d.daysLeft} days left`}</b></div>
        </div>
        <div className="mt-4"><p className="mb-1 text-xs text-muted">Overall progress, calculated from {m.total} tasks weighted by their estimated hours</p><Bar value={Number(p.progress || 0)} /></div>
      </Panel>
      <Strip items={[["Tasks", m.total], ["Completed", `${m.completionRate}%`], ["Overdue", m.overdue], ["Hours", hours(m)]]} />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Weekly activity"><Weekly data={d.weekly} /></Panel>
        <div className="grid content-start gap-5"><Panel title="Tasks by status"><Mix data={m.byStatus} /></Panel><Panel title="Tasks by priority"><Mix data={m.byPriority} /></Panel></div>
      </div>
      <Panel title={`Team (${arr(d.members).length})`} pad={false}>
        <Table rows={arr(d.members)} empty="No one is on this project yet." art="tv-empty-employees" cols={[
          { head: "Person", cell: (r) => role === "employee" ? <b>{r.name}</b> : <Link className="flex items-center gap-2 font-semibold hover:text-orange" href={`/${role}/people/${r.id}`}><Avatar name={r.name} />{r.name}</Link> },
          { head: "Designation", cell: (r) => r.position || "-" }, { head: "Tasks", cell: (r) => `${r.done} of ${r.tasks} done` }, { head: "Share", cell: (r) => <Bar value={r.tasks ? (r.done / r.tasks) * 100 : 0} /> },
        ]} />
      </Panel>
      <Panel title="Tasks" pad={false}>
        <Table rows={arr(d.tasks)} empty="No tasks yet." art="tv-empty-tasks" cols={[
          { head: "Task", cell: (t) => <b>{t.title}</b> }, { head: "Assignee", cell: (t) => t.assignee_name || "-" }, { head: "Priority", cell: (t) => <Badge>{t.priority || "medium"}</Badge> },
          { head: "Status", cell: (t) => <Badge>{String(t.status)}</Badge> }, { head: "Progress", cell: (t) => <Bar value={Number(t.progress || 0)} /> }, { head: "Due", cell: (t) => <span className="whitespace-nowrap text-muted">{when(t.due_date)}</span> },
        ]} />
      </Panel>
    </Page>
  );
}
