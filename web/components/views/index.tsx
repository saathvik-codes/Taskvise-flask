import type { ComponentType } from "react";
import { LeaveView, NotificationsView, ProfileView } from "./common";
import { AdminAnalytics, AdminSkillGap, NotesView, PaymentsView, SkillsView, TeamView, WorkloadBalancer } from "./extra";
import { ProjectsView } from "./projects";
import { AdminDashboard, AdminEmployees, AdminSettings, EmployeeOverview, EmployeeReports, EmployeeSettings, LeadOverview, LeadReports, WorkloadView } from "./roles";
import { TasksView } from "./tasks";

const lead = {
  overview: LeadOverview, team: TeamView, projects: ProjectsView, tasks: TasksView, workload: WorkloadBalancer, skills: SkillsView,
  reports: LeadReports, notifications: NotificationsView, profile: ProfileView, settings: EmployeeSettings,
};

export const VIEWS: Record<string, Record<string, ComponentType>> = {
  employee: { overview: EmployeeOverview, tasks: TasksView, projects: ProjectsView, workload: WorkloadView, leave: LeaveView, reports: EmployeeReports, notifications: NotificationsView, profile: ProfileView, settings: EmployeeSettings },
  admin: { dashboard: AdminDashboard, employees: AdminEmployees, projects: ProjectsView, tasks: TasksView, workload: WorkloadBalancer, analytics: AdminAnalytics, skills: AdminSkillGap, profile: ProfileView, settings: AdminSettings },
  manager: { ...lead, leave: LeaveView, payments: PaymentsView, notes: NotesView },
  hr: { ...lead, leave: LeaveView, payments: PaymentsView, notes: NotesView },
  teamlead: { ...lead, notes: NotesView },
};
