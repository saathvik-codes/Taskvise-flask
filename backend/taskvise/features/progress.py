"""Progress is calculated from the work, never typed in.

Task:    to do 0 | in progress = hours used against the estimate (5 to 90) | in review at least 90 | done 100.
Project: the tasks' progress, weighted by their estimated hours. A project with every task done is marked completed,
         and reopens as active when a task is reopened.
The numbers are refreshed after any request that changes tasks or projects, so every screen shows the same figure."""
from ..core import (
    PROJECTS_CSV, PROJECT_FIELDNAMES, TASKS_CSV, TASK_FIELDNAMES, app, find_by_id, jsonify, login_required, normalize_task_status, read_csv, request,
    session, update_by_id,
)
from ..core import _mysql_local


def _num(value):
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def task_progress(task):
    status = normalize_task_status(task.get('status'))
    estimated, used = _num(task.get('estimated_hours')), _num(task.get('actual_hours'))
    share = round(used / estimated * 100) if estimated > 0 else None
    if status == 'completed':
        return 100
    if status == 'review':
        return max(90, min(95, share)) if share is not None else 90
    if status == 'in-progress':
        return max(5, min(90, share)) if share is not None else 25
    return 0


def project_progress(tasks):
    if not tasks:
        return 0
    weights = [(_num(t.get('estimated_hours')) or 1.0, task_progress(t)) for t in tasks]
    total = sum(w for w, _ in weights)
    return round(sum(w * p for w, p in weights) / total)


def _save(path, row_id, updates, fields):
    """One write, retried once on a fresh connection if the pooled one was dropped by the database."""
    try:
        update_by_id(path, row_id, updates, fields)
    except Exception:
        _mysql_local.conn = None
        update_by_id(path, row_id, updates, fields)


def recompute_all():
    """Bring every stored task and project in line with the rules above. Only rows that differ are written."""
    tasks = read_csv(TASKS_CSV)
    changed = 0
    for task in tasks:
        value = str(task_progress(task))
        if str(task.get('progress', '')).strip() != value:
            _save(TASKS_CSV, task['id'], {'progress': value}, TASK_FIELDNAMES)
            task['progress'] = value
            changed += 1
    by_project = {}
    for task in tasks:
        if task.get('project_id'):
            by_project.setdefault(str(task['project_id']), []).append(task)
    for project in read_csv(PROJECTS_CSV):
        mine = by_project.get(str(project.get('id')), [])
        if not mine:
            continue
        updates = {}
        value = str(project_progress(mine))
        if str(project.get('progress', '')).strip() != value:
            updates['progress'] = value
        everything_done = all(normalize_task_status(t.get('status')) == 'completed' for t in mine)
        status = str(project.get('status') or '').strip().lower()
        if everything_done and status != 'completed':
            updates['status'] = 'completed'
        elif not everything_done and status == 'completed':
            updates['status'] = 'active'
        if updates:
            _save(PROJECTS_CSV, project['id'], updates, PROJECT_FIELDNAMES)
            changed += 1
    return changed


@app.after_request
def keep_progress_current(response):
    path = request.path
    if (request.method in ('POST', 'PUT', 'PATCH', 'DELETE') and path.startswith('/api/') and response.status_code < 400
            and any(key in path for key in ('task', 'project', 'timer', 'upload'))):
        try:
            recompute_all()
        except Exception as exc:  # the saved change must not fail because the recalculation did
            print(f'Progress recalculation failed: {exc}')
    return response


@app.route('/api/employee/tasks/log-time', methods=['POST'])
@login_required
def api_log_time():
    """Hours worked on a task. Logging time is what moves a task's progress; the first entry also starts the task."""
    data = request.get_json(silent=True) or {}
    task = find_by_id(TASKS_CSV, data.get('task_id'))
    if not task:
        return jsonify({'error': 'Task not found'}), 404
    if str(task.get('assignee_id')) != str(session.get('user_id')):
        return jsonify({'error': 'You can only log time on your own tasks'}), 403
    hours = _num(data.get('hours'))
    if not 0 < hours <= 24:
        return jsonify({'error': 'Enter between a quarter of an hour and 24 hours'}), 400
    updates = {'actual_hours': f"{_num(task.get('actual_hours')) + hours:g}"}
    if normalize_task_status(task.get('status')) == 'pending':
        updates['status'] = 'in-progress'
    update_by_id(TASKS_CSV, task['id'], updates, TASK_FIELDNAMES)
    recompute_all()
    fresh = find_by_id(TASKS_CSV, task['id']) or {}
    return jsonify({'ok': True, 'actualHours': fresh.get('actual_hours'), 'status': fresh.get('status'), 'progress': fresh.get('progress')})
