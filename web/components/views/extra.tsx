"use client";
import { Bars, Donut, HBars } from "@/components/charts";
import Link from "next/link";
import { useState } from "react";
import { api, money, when } from "@/lib/api";
import { apiBase } from "@/lib/nav";
import { Avatar, Badge, Bar, Empty, Field, Loading, Msg, Page, Panel, Strip, Table, ViewLink, useApi } from "@/components/kit";
import { Confirm, Modal } from "@/components/Modal";
import { useRole } from "./common";

const arr = (x: any): any[] => (Array.isArray(x) ? x : []);

// ---- people: list, detail dialog, and (admin) edit and remove ----
export function TeamView() {
  const role = useRole(); const base = apiBase(role);
  const url = role === "admin" ? "/api/admin/employees" : `/api/${base}/employees`;
  const { data, loading, error, reload } = useApi<any[]>(url);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("all");
  const [detail, setDetail] = useState<any | null>(null);
  const [edit, setEdit] = useState<any | null>(null);
  const [remove, setRemove] = useState<any | null>(null);
  const [add, setAdd] = useState<Record<string, string> | null>(null);
  const [msg, setMsg] = useState("");
  if (loading) return <Loading />;
  const all = arr(data);
  const departments = [...new Set(all.map((p) => p.department).filter(Boolean))] as string[];
  const rows = all.filter((p) => (dept === "all" || p.department === dept) && `${p.name} ${p.email} ${p.position}`.toLowerCase().includes(q.trim().toLowerCase()));
  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await api("/api/admin/employees", { body: add }); setAdd(null); reload(); } catch (err) { setMsg(err instanceof Error ? err.message : "Could not add"); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await api(`/api/admin/employees/${edit.id}`, { method: "PUT", body: { name: edit.name, position: edit.position, department: edit.department, phone: edit.phone, location: edit.location, skills: edit.skills, role: edit.role } }); setEdit(null); reload(); }
    catch (err) { setMsg(err instanceof Error ? err.message : "Could not save"); }
  }
  return (
    <Page title={role === "hr" ? "People" : "Team"} subtitle={`${all.length} people`}
      actions={<>
        <input className="dx-input w-48" type="search" placeholder="Search people" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="dx-input w-auto" aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}><option value="all">All departments</option>{departments.map((d) => <option key={d}>{d}</option>)}</select>
        {role === "admin" && <button className="dx-btn dx-primary" onClick={() => { setMsg(""); setAdd({ name: "", email: "", department: "", position: "", role: "employee", password: "" }); }}>Add employee</button>}
      </>}>
      <p className="-mt-2 text-sm text-muted">Press <b>View</b> on any row for the full profile: tasks, hours, projects, leave and a weekly performance trend.</p>
      {error && <Msg>{error}</Msg>}
      <Panel pad={false}>
        <Table rows={rows} empty="No one matches." art="tv-empty-employees" cols={[
          { head: "Name", cell: (r) => <button className="flex items-center gap-2 text-left" onClick={() => setDetail(r)}><Avatar name={r.name} /><span><b className="block text-sm hover:text-orange">{r.name}</b><span className="text-xs text-muted">{r.email}</span></span></button> },
          { head: "Department", cell: (r) => r.department },
          { head: "Designation", cell: (r) => r.position || "-" },
          { head: "Done", cell: (r) => r.completedTasks ?? "-" },
          { head: "Completion", cell: (r) => (r.completionRate != null ? <Bar value={Number(r.completionRate)} /> : "-") },
          { head: "Actions", cell: (r: any) => <span className="flex gap-1.5"><ViewLink href={`/${role}/people/${r.id}`} />{role === "admin" && <><button className="dx-btn dx-ghost min-h-8" onClick={() => { setMsg(""); setEdit({ ...r }); }}>Edit</button><button className="dx-btn dx-danger min-h-8" onClick={() => setRemove(r)}>Remove</button></>}</span> },
        ]} />
      </Panel>

      <Modal open={!!detail} title={detail?.name || ""} onClose={() => setDetail(null)}>
        {detail && (
          <div className="grid gap-3 text-sm">
            <div className="flex items-center gap-3"><Avatar name={detail.name} /><div><b>{detail.position || "Team member"}</b><p className="text-muted">{detail.department}</p></div></div>
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs text-muted">Email</dt><dd className="break-all">{detail.email}</dd></div>
              <div><dt className="text-xs text-muted">Phone</dt><dd>{detail.phone || "-"}</dd></div>
              <div><dt className="text-xs text-muted">Location</dt><dd>{detail.location || "-"}</dd></div>
              <div><dt className="text-xs text-muted">Joined</dt><dd>{when(detail.join_date) || "-"}</dd></div>
            </dl>
            <Link className="dx-btn dx-primary w-fit" href={`/${role}/people/${detail.id}`}>Open full profile and performance</Link>
            <div><dt className="text-xs text-muted">Skills</dt><dd className="mt-1 flex flex-wrap gap-1.5">{String(detail.skills || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => <span key={s} className="rounded-md bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange-dark">{s}</span>)}{!detail.skills && <span className="text-muted">None listed</span>}</dd></div>
          </div>
        )}
      </Modal>

      <Modal open={!!add} title="Add employee" onClose={() => setAdd(null)}>
        {add && (
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input className="dx-input" required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /></Field>
            <Field label="Email"><input className="dx-input" type="email" required value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} /></Field>
            <Field label="Department"><input className="dx-input" required value={add.department} onChange={(e) => setAdd({ ...add, department: e.target.value })} /></Field>
            <Field label="Designation"><input className="dx-input" required value={add.position} onChange={(e) => setAdd({ ...add, position: e.target.value })} /></Field>
            <Field label="Role"><select className="dx-input" value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })}><option value="employee">Employee</option><option value="teamlead">Team lead</option><option value="manager">Manager</option><option value="hr">HR</option><option value="admin">Admin</option></select></Field>
            <Field label="Temporary password"><input className="dx-input" type="password" minLength={8} required value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} /></Field>
            {msg && <div className="sm:col-span-2"><Msg>{msg}</Msg></div>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="dx-btn dx-ghost" onClick={() => setAdd(null)}>Cancel</button><button className="dx-btn dx-primary">Add employee</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!edit} title="Edit employee" onClose={() => setEdit(null)}>
        {edit && (
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input className="dx-input" required value={edit.name || ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Designation"><input className="dx-input" value={edit.position || ""} onChange={(e) => setEdit({ ...edit, position: e.target.value })} /></Field>
            <Field label="Department"><input className="dx-input" value={edit.department || ""} onChange={(e) => setEdit({ ...edit, department: e.target.value })} /></Field>
            <Field label="Phone"><input className="dx-input" value={edit.phone || ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Location"><input className="dx-input" value={edit.location || ""} onChange={(e) => setEdit({ ...edit, location: e.target.value })} /></Field>
            <Field label="Role"><select className="dx-input" value={edit.role || "employee"} onChange={(e) => setEdit({ ...edit, role: e.target.value })}><option value="employee">Employee</option><option value="teamlead">Team lead</option><option value="manager">Manager</option><option value="hr">HR</option><option value="admin">Admin</option></select></Field>
            <div className="sm:col-span-2"><Field label="Skills (comma separated)"><input className="dx-input" value={edit.skills || ""} onChange={(e) => setEdit({ ...edit, skills: e.target.value })} /></Field></div>
            {msg && <div className="sm:col-span-2"><Msg>{msg}</Msg></div>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="dx-btn dx-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="dx-btn dx-primary">Save changes</button></div>
          </form>
        )}
      </Modal>
      <Confirm open={!!remove} title="Remove employee" text={`Remove ${remove?.name}? Their account is deleted and their tasks become unassigned.`} action="Remove" onClose={() => setRemove(null)} onConfirm={async () => { await api(`/api/admin/employees/${remove.id}`, { method: "DELETE" }); reload(); }} />
    </Page>
  );
}

// ---- team notes (manager, HR, team lead) ----
export function NotesView() {
  const { data, loading, reload } = useApi<any[]>("/api/notes");
  const [form, setForm] = useState<{ id?: string; title: string; content: string; priority: string } | null>(null);
  const [remove, setRemove] = useState<any | null>(null);
  const [msg, setMsg] = useState("");
  if (loading) return <Loading />;
  const notes = arr(data).sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { if (form!.id) await api(`/api/notes/${form!.id}`, { method: "PUT", body: form }); else await api("/api/notes", { body: form }); setForm(null); reload(); } catch (err) { setMsg(err instanceof Error ? err.message : "Could not save"); }
  }
  async function pin(n: any) { await api(`/api/notes/${n.id}`, { method: "PUT", body: { is_pinned: String(n.is_pinned) === "true" ? "false" : "true" } }); reload(); }
  return (
    <Page title="Team notes" subtitle={`${notes.length} notes`} actions={<button className="dx-btn dx-primary" onClick={() => { setMsg(""); setForm({ title: "", content: "", priority: "normal" }); }}>New note</button>}>
      {notes.length === 0 ? <Panel><Empty text="No notes yet. Write the first one." art="tv-empty-notes" /></Panel> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {notes.sort((a, b) => Number(String(b.is_pinned) === "true") - Number(String(a.is_pinned) === "true")).map((n) => (
            <article key={n.id} className="dx-card grid content-start gap-2 p-4">
              <div className="flex items-start justify-between gap-2"><h3 className="font-bold">{n.title}</h3>{String(n.priority) === "high" && <Badge>high</Badge>}</div>
              <p className="line-clamp-5 whitespace-pre-line text-sm text-slate">{n.content}</p>
              <p className="text-xs text-muted">{n.author} · {when(n.updated_at || n.created_at)}</p>
              <div className="flex gap-1.5"><button className="dx-btn dx-ghost min-h-8" onClick={() => pin(n)}>{String(n.is_pinned) === "true" ? "Unpin" : "Pin"}</button><button className="dx-btn dx-ghost min-h-8" onClick={() => { setMsg(""); setForm({ id: n.id, title: n.title, content: n.content, priority: n.priority || "normal" }); }}>Edit</button><button className="dx-btn dx-danger min-h-8" onClick={() => setRemove(n)}>Delete</button></div>
            </article>
          ))}
        </div>
      )}
      <Modal open={!!form} title={form?.id ? "Edit note" : "New note"} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="grid gap-3">
            <Field label="Title"><input className="dx-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Note"><textarea className="dx-input" rows={6} required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Field>
            <Field label="Priority"><select className="dx-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="normal">Normal</option><option value="high">High</option></select></Field>
            {msg && <Msg>{msg}</Msg>}
            <div className="flex justify-end gap-2"><button type="button" className="dx-btn dx-ghost" onClick={() => setForm(null)}>Cancel</button><button className="dx-btn dx-primary">Save note</button></div>
          </form>
        )}
      </Modal>
      <Confirm open={!!remove} title="Delete note" text={`Delete "${remove?.title}"?`} onClose={() => setRemove(null)} onConfirm={async () => { await api(`/api/notes/${remove.id}`, { method: "DELETE" }); reload(); }} />
    </Page>
  );
}

// ---- payroll ----
export function PaymentsView() {
  const { data, loading, error } = useApi<any>("/api/manager/payments");
  const [team, setTeam] = useState("all");
  if (loading) return <Loading />;
  const payments = arr(data?.payments).filter((p) => team === "all" || p.department === team);
  const teams = [...new Set(arr(data?.payments).map((p) => p.department).filter(Boolean))] as string[];
  const pay = (p: any) => Number(p.base_salary || 0) + Number(p.bonus || 0);
  const paid = payments.filter((p) => String(p.payment_status).toLowerCase() === "paid").length;
  return (
    <Page title="Payroll" subtitle="Monthly pay for the people you manage."
      actions={<select className="dx-input w-auto" aria-label="Department" value={team} onChange={(e) => setTeam(e.target.value)}><option value="all">All departments</option>{teams.map((t) => <option key={t}>{t}</option>)}</select>}>
      {error && <Msg>{error}</Msg>}
      <Strip items={[["People", payments.length], ["Scheduled total", money(payments.reduce((t, p) => t + pay(p), 0))], ["Paid", paid], ["Pending", payments.length - paid]]} />
      <Panel pad={false}>
        <Table rows={payments} empty="No payroll rows." art="tv-empty-employees" cols={[
          { head: "Employee", cell: (p) => <b>{p.employee_name}</b> }, { head: "Role", cell: (p) => p.role }, { head: "Department", cell: (p) => p.department },
          { head: "Pay", cell: (p) => <span>{money(pay(p))}<span className="block text-xs text-muted">{p.pay_cycle}</span></span> }, { head: "Next pay date", cell: (p) => <span className="text-muted">{when(p.next_pay_date)}</span> }, { head: "Status", cell: (p) => <Badge>{String(p.payment_status || "scheduled")}</Badge> },
        ]} />
      </Panel>
    </Page>
  );
}

// ---- workload balancer: see who is overloaded and move tasks ----
export function WorkloadBalancer() {
  const role = useRole(); const base = apiBase(role);
  const people = useApi<any[]>(`/api/${base}/employees`);
  const tasks = useApi<any[]>(`/api/${base}/tasks`);
  const [moving, setMoving] = useState<any | null>(null);
  const [to, setTo] = useState("");
  if (people.loading || tasks.loading) return <Loading />;
  const open = arr(tasks.data).filter((t) => !["done", "completed"].includes(String(t.status).toLowerCase()));
  const load = arr(people.data).map((p) => {
    const mine = open.filter((t) => String(t.assignee_id) === String(p.id));
    const hours = mine.reduce((s, t) => s + Number(t.estimated_hours || 0) - Number(t.actual_hours || 0), 0);
    return { ...p, mine, hours: Math.max(0, hours), overdue: mine.filter((t) => t.due_date && new Date(t.due_date) < new Date()).length };
  }).sort((a, b) => b.mine.length - a.mine.length);
  const avg = load.length ? load.reduce((s, p) => s + p.mine.length, 0) / load.length : 0;
  const level = (n: number) => (n > avg * 1.4 + 1 ? "high" : n < avg * 0.6 ? "low" : "balanced");
  async function move() {
    await api(role === "admin" ? `/api/admin/tasks/${moving.id}` : `/api/${base}/tasks/${moving.id}`, { method: "PUT", body: { assignee_id: to, assignedTo: to } });
    setMoving(null); setTo(""); tasks.reload();
  }
  return (
    <Page title="Workload balancer" subtitle={`${open.length} open tasks across ${load.length} people (average ${avg.toFixed(1)} each).`}>
      <div className="grid gap-4 md:grid-cols-2">
        {load.map((p) => (
          <Panel key={p.id} title={p.name} actions={<Badge>{level(p.mine.length)}</Badge>}>
            <div className="mb-3 grid grid-cols-3 gap-2 text-center text-sm"><div><b className="block text-lg">{p.mine.length}</b><span className="text-muted">open</span></div><div><b className="block text-lg">{Math.round(p.hours)}h</b><span className="text-muted">remaining</span></div><div><b className="block text-lg">{p.overdue}</b><span className="text-muted">overdue</span></div></div>
            {p.mine.length === 0 ? <p className="text-sm text-muted">Nothing assigned.</p> : (
              <ul className="grid gap-1.5">{p.mine.slice(0, 5).map((t: any) => <li key={t.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{t.title}</span><button className="dx-btn dx-ghost min-h-7 flex-none text-xs" onClick={() => { setMoving(t); setTo(""); }}>Move</button></li>)}</ul>
            )}
          </Panel>
        ))}
      </div>
      <Modal open={!!moving} title="Move task" onClose={() => setMoving(null)}>
        {moving && (
          <div className="grid gap-3">
            <p className="text-sm"><b>{moving.title}</b> is with {moving.assignee_name}. Who should take it?</p>
            <select className="dx-input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="New assignee"><option value="">Choose a person</option>{load.filter((p) => String(p.id) !== String(moving.assignee_id)).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mine.length} open)</option>)}</select>
            <div className="flex justify-end gap-2"><button className="dx-btn dx-ghost" onClick={() => setMoving(null)}>Cancel</button><button className="dx-btn dx-primary" disabled={!to} onClick={move}>Move task</button></div>
          </div>
        )}
      </Modal>
    </Page>
  );
}

// ---- skills coverage and learning suggestions ----
export function SkillsView() {
  const role = useRole(); const base = apiBase(role) === "teamlead" ? "teamlead" : "manager";
  const { data, loading, error } = useApi<any>(`/api/${base}/skills`);
  if (loading) return <Loading />;
  const departments = arr(data?.departments);
  return (
    <Page title="Skills" subtitle="What your people know, where coverage is thin, and what to learn next.">
      {error && <Msg>{error}</Msg>}
      {departments.length === 0 && <Panel><Empty text="No skills listed yet. People add skills in their profile." art="tv-empty-skills" /></Panel>}
      <div className="grid gap-4 lg:grid-cols-2">
        {departments.map((d) => (
          <Panel key={d.department} title={`${d.department} (${d.people})`}>
            <p className="dx-label">Top skills</p>
            <div className="mb-3 flex flex-wrap gap-1.5">{arr(d.top_skills).map((s) => <span key={s.skill} className="rounded-md bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange-dark">{s.skill} · {s.people}</span>)}{!arr(d.top_skills).length && <span className="text-sm text-muted">None yet</span>}</div>
            <p className="dx-label">Thin coverage (one person or nobody)</p>
            <div className="mb-3 flex flex-wrap gap-1.5">{arr(d.gaps).map((g) => <Badge key={g.skill}>{g.people === 0 ? `${g.skill}: nobody` : `${g.skill}: one person`}</Badge>)}{!arr(d.gaps).length && <span className="text-sm text-muted">Well covered</span>}</div>
            {arr(d.suggestions).length > 0 && (<><p className="dx-label">Suggested learning</p><ul className="grid gap-1 text-sm">{arr(d.suggestions).map((s) => <li key={s.id}><b>{s.name}</b> <span className="text-muted">could learn {s.learn.join(", ")}</span></li>)}</ul></>)}
          </Panel>
        ))}
      </div>
    </Page>
  );
}

// ---- admin analytics and skill gaps ----
export function AdminAnalytics() {
  const { data, loading, error } = useApi<any>("/api/admin/analytics");
  if (loading) return <Loading />;
  const d = data || {};
  const co = arr(d.company_overview)[0] || {};
  return (
    <Page title="Analytics" subtitle={co.company || "Delivery across departments and months."}>
      {error && <Msg>{error}</Msg>}
      <Strip items={[["People", co.employee_count], ["Projects", co.project_count], ["Tasks", co.task_count], ["Departments", arr(d.department_stats).length]]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Tasks per month"><Bars labels={arr(d.monthly_stats).map((r) => String(r.month))} series={[{ name: "Created", values: arr(d.monthly_stats).map((r) => Number(r.tasks || 0)) }, { name: "Completed", values: arr(d.monthly_stats).map((r) => Number(r.completed || 0)) }]} /></Panel>
        <Panel title="People by department"><Donut data={arr(d.department_stats).map((r) => ({ label: String(r.department), value: Number(r.employee_count || 0) }))} /></Panel>
        <Panel title="Productivity by department"><HBars unit="%" max={100} data={arr(d.department_stats).map((r) => ({ label: String(r.department), value: Math.round(Number(r.productivity || 0)) }))} /></Panel>
        <Panel title="Top performers by tasks done"><HBars data={arr(d.top_performers).slice(0, 8).map((r) => ({ label: String(r.name), value: Number(r.completed_tasks ?? 0) }))} /></Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Departments" pad={false}><Table rows={arr(d.department_stats)} empty="No department data." art="tv-empty-analytics" cols={[{ head: "Department", cell: (r) => <b>{r.department}</b> }, { head: "People", cell: (r) => r.employee_count }, { head: "Projects", cell: (r) => r.project_count }, { head: "Progress", cell: (r) => <Bar value={Number(r.avg_progress || 0)} /> }, { head: "Productivity", cell: (r) => `${Math.round(Number(r.productivity || 0))}%` }]} /></Panel>
        <Panel title="Last six months" pad={false}><Table rows={arr(d.monthly_stats)} empty="No monthly data." art="tv-empty-analytics" cols={[{ head: "Month", cell: (r) => <b>{r.month}</b> }, { head: "Tasks", cell: (r) => r.tasks }, { head: "Completed", cell: (r) => r.completed }, { head: "Hours", cell: (r) => r.hours }]} /></Panel>
        <Panel title="Top performers" pad={false}><Table rows={arr(d.top_performers)} empty="No data." art="tv-empty-analytics" cols={[{ head: "Name", cell: (r) => <b>{r.name}</b> }, { head: "Department", cell: (r) => r.department }, { head: "Done", cell: (r) => `${r.completed_tasks}/${r.total_tasks}` }, { head: "Score", cell: (r) => <Bar value={Number(r.score || 0)} /> }]} /></Panel>
        <Panel title="Workload by department" pad={false}><Table rows={arr(d.workload_insights)} empty="No data." art="tv-empty-analytics" cols={[{ head: "Department", cell: (r) => <b>{r.department || r.name}</b> }, { head: "Active", cell: (r) => r.active_tasks }, { head: "Overdue", cell: (r) => r.overdue_tasks }, { head: "State", cell: (r) => <Badge>{String(r.state || "balanced")}</Badge> }]} /></Panel>
      </div>
    </Page>
  );
}

export function AdminSkillGap() {
  const { data, loading, error } = useApi<any>("/api/admin/skill-gap");
  const [sev, setSev] = useState("all");
  if (loading) return <Loading />;
  const d = data || {}; const sm = d.summary || {};
  const rows = arr(d.rows).filter((r) => sev === "all" || String(r.gap_severity).toLowerCase() === sev);
  return (
    <Page title="Skill gaps" subtitle="Skills projects need that the team does not yet have."
      actions={<select className="dx-input w-auto" aria-label="Severity" value={sev} onChange={(e) => setSev(e.target.value)}><option value="all">All severities</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>}>
      {error && <Msg>{error}</Msg>}
      <Strip items={[["Projects analysed", sm.projects_analyzed], ["High gaps", sm.high], ["Medium", sm.medium], ["Average match", `${sm.avg_match_rate ?? 0}%`]]} />
      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <Panel title="Projects" pad={false}>
          <Table rows={rows} empty="No skill gaps found." art="tv-empty-skills" cols={[
            { head: "Project", cell: (r) => <span><b className="block">{r.project_name}</b><span className="text-xs text-muted">{r.recommendation}</span></span> },
            { head: "Missing", cell: (r) => <span className="flex flex-wrap gap-1">{arr(r.missing_skills).map((s: any) => <Badge key={String(s)}>{String(s)}</Badge>)}{!arr(r.missing_skills).length && <span className="text-muted">None</span>}</span> },
            { head: "Severity", cell: (r) => <Badge>{String(r.gap_severity || "low")}</Badge> },
            { head: "Match", cell: (r) => <Bar value={Number(r.match_rate || 0)} /> },
          ]} />
        </Panel>
        <div className="grid content-start gap-5">
          <Panel title="Most missing skills"><ul className="grid gap-1.5 text-sm">{arr(d.missing_skill_counts).map((s) => <li key={s.skill} className="flex justify-between"><span>{s.skill}</span><b>{s.count}</b></li>)}</ul></Panel>
          <Panel title="Recommended training"><ul className="grid gap-1.5 text-sm">{arr(d.recommended_training).map((s) => <li key={s.skill} className="flex justify-between"><span>{s.skill}</span><span className="text-muted">{s.count} projects</span></li>)}</ul></Panel>
        </div>
      </div>
    </Page>
  );
}
