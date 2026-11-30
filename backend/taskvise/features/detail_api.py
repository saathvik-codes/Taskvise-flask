"""Detail pages: everything about one person or one project, with performance metrics and a weekly trend."""
from collections import Counter
from datetime import date, datetime, timedelta

from ..core import (
    EMP_CSV, LEAVE_CSV, NOTIF_CSV, PROJECTS_CSV, PROJECT_MEMBERS_CSV, TASKS_CSV, TEAMS_CSV, USERS_CSV,
    app, find_by_id, get_manager_data, is_task_overdue, jsonify, login_required, normalize_task_status, read_csv, session,
)


def _num(value):
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _day(text):
    try:
        return datetime.strptime(str(text)[:10], '%Y-%m-%d').date()
    except ValueError:
        return None


def task_metrics(tasks):
    status = Counter(normalize_task_status(t.get('status')) for t in tasks)
    done = status.get('completed', 0)
    estimated = sum(_num(t.get('estimated_hours')) for t in tasks)
    tracked = sum(_num(t.get('actual_hours')) for t in tasks)
    finished = [t for t in tasks if normalize_task_status(t.get('status')) == 'completed']
    on_budget = len([t for t in finished if not _num(t.get('estimated_hours')) or _num(t.get('actual_hours')) <= _num(t.get('estimated_hours'))])
    return {
        'total': len(tasks), 'completed': done, 'inProgress': status.get('in-progress', 0), 'review': status.get('review', 0),
        'todo': status.get('todo', 0) + status.get('pending', 0), 'overdue': len([t for t in tasks if is_task_overdue(t)]),
        'completionRate': round(done / len(tasks) * 100) if tasks else 0,
        'onBudgetRate': round(on_budget / len(finished) * 100) if finished else None,
        'avgProgress': round(sum(_num(t.get('progress')) for t in tasks) / len(tasks)) if tasks else 0,
        'estimatedHours': round(estimated, 1), 'trackedHours': round(tracked, 1),
        'utilisation': round(tracked / estimated * 100) if estimated else None,
        'byPriority': dict(Counter(str(t.get('priority') or 'medium').lower() for t in tasks)),
        'byStatus': dict(status),
    }


def weekly(tasks, weeks=8):
    """Tasks created, due and completed per week, so a trend is visible."""
    today = date.today()
    start = today - timedelta(days=today.weekday() + 7 * (weeks - 1))
    buckets = [{'week': (start + timedelta(days=7 * i)).isoformat(), 'created': 0, 'due': 0, 'completed': 0} for i in range(weeks)]

    def slot(text):
        d = _day(text)
        idx = (d - start).days // 7 if d else -1
        return buckets[idx] if 0 <= idx < weeks else None
    for t in tasks:
        b = slot(t.get('created_at'))
        if b:
            b['created'] += 1
        b = slot(t.get('due_date'))
        if b:
            b['due'] += 1
            if normalize_task_status(t.get('status')) == 'completed':
                b['completed'] += 1
    return buckets


def _may_view_person(target_id):
    role, me = session.get('role'), str(session.get('user_id', ''))
    if str(target_id) == me or role in ('admin', 'hr', 'platform_admin'):
        return True
    if role in ('manager', 'teamlead'):
        return str(target_id) in {str(e.get('id')) for e in get_manager_data(me).get('employees', [])}
    return False


@app.route('/api/insights/employee/<employee_id>')
@login_required
def api_insight_employee(employee_id):
    if not _may_view_person(employee_id):
        return jsonify({'error': 'You can only open people on your own team'}), 403
    emp = find_by_id(EMP_CSV, employee_id)
    if not emp:
        return jsonify({'error': 'Not found'}), 404
    user = find_by_id(USERS_CSV, employee_id) or {}
    tasks = sorted([t for t in read_csv(TASKS_CSV) if str(t.get('assignee_id')) == str(employee_id)], key=lambda t: str(t.get('due_date') or '9999'))
    member_of = {str(m.get('project_id')) for m in read_csv(PROJECT_MEMBERS_CSV) if str(m.get('employee_id')) == str(employee_id)}
    projects = [p for p in read_csv(PROJECTS_CSV) if str(p.get('id')) in member_of or str(p.get('owner_id')) == str(employee_id)]
    leave = [l for l in read_csv(LEAVE_CSV) if str(l.get('employee_id')) == str(employee_id)]
    approved_days = 0
    for l in leave:
        a, b = _day(l.get('start_date')), _day(l.get('end_date'))
        if str(l.get('status')).lower() == 'approved' and a and b:
            approved_days += (b - a).days + 1
    people = {str(e.get('id')): e.get('name') for e in read_csv(EMP_CSV)}
    team = find_by_id(TEAMS_CSV, user.get('team_id')) if user.get('team_id') else None
    activity = sorted([n for n in read_csv(NOTIF_CSV) if str(n.get('user_id')) == str(employee_id)], key=lambda n: str(n.get('created_at')), reverse=True)[:10]
    return jsonify({
        'profile': {k: emp.get(k) for k in ('id', 'name', 'email', 'position', 'department', 'company', 'phone', 'location', 'skills', 'join_date', 'last_login', 'productivity', 'status', 'avatar_url')},
        'role': user.get('role') or 'employee',
        'reportsTo': {'manager': people.get(str(user.get('manager_id'))) or None, 'teamLead': people.get(str(user.get('teamlead_id'))) or None, 'team': (team or {}).get('name')},
        'metrics': task_metrics(tasks), 'weekly': weekly(tasks),
        'tasks': [{k: t.get(k) for k in ('id', 'title', 'status', 'priority', 'due_date', 'progress', 'estimated_hours', 'actual_hours', 'project_id')} for t in tasks],
        'projects': [{k: p.get(k) for k in ('id', 'name', 'status', 'progress', 'end_date')} for p in projects],
        'leave': {'requests': len(leave), 'approvedDays': approved_days, 'items': leave[-5:]},
        'activity': [{k: n.get(k) for k in ('id', 'title', 'message', 'created_at')} for n in activity],
    })


@app.route('/api/insights/project/<project_id>')
@login_required
def api_insight_project(project_id):
    project = find_by_id(PROJECTS_CSV, project_id)
    if not project:
        return jsonify({'error': 'Not found'}), 404
    me = str(session.get('user_id', ''))
    members_rows = [m for m in read_csv(PROJECT_MEMBERS_CSV) if str(m.get('project_id')) == str(project_id)]
    if session.get('role') == 'employee' and me not in {str(m.get('employee_id')) for m in members_rows} and str(project.get('owner_id')) != me:
        return jsonify({'error': 'You are not on this project'}), 403
    tasks = [t for t in read_csv(TASKS_CSV) if str(t.get('project_id')) == str(project_id)]
    people = {str(e.get('id')): e for e in read_csv(EMP_CSV)}
    ids = {str(m.get('employee_id')) for m in members_rows} | {str(t.get('assignee_id')) for t in tasks if t.get('assignee_id')}
    members = []
    for mid in sorted(ids):
        if mid not in people:
            continue
        mine = [t for t in tasks if str(t.get('assignee_id')) == mid]
        members.append({'id': mid, 'name': people[mid].get('name'), 'position': people[mid].get('position'), 'tasks': len(mine),
                        'done': len([t for t in mine if normalize_task_status(t.get('status')) == 'completed'])})
    end = _day(project.get('end_date'))
    return jsonify({
        'project': {k: project.get(k) for k in ('id', 'name', 'description', 'status', 'progress', 'start_date', 'end_date', 'company')},
        'owner': (people.get(str(project.get('owner_id'))) or {}).get('name'),
        'daysLeft': (end - date.today()).days if end else None,
        'metrics': task_metrics(tasks), 'weekly': weekly(tasks), 'members': members,
        'tasks': [{k: t.get(k) for k in ('id', 'title', 'status', 'priority', 'due_date', 'progress', 'assignee_name', 'estimated_hours', 'actual_hours')} for t in sorted(tasks, key=lambda t: str(t.get('due_date') or '9999'))],
    })
