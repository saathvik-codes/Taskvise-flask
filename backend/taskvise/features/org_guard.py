"""Access rules applied to every API request, before any handler runs.

1. Role: /api/admin is for admins, /api/manager for managers and HR, /api/teamlead for team leads (and the roles above them).
2. Organisation: a record addressed by id (employee, task, project, note) or named in a request body must belong to the
   caller's own company.
3. Ownership: an employee can only touch their own tasks.
Platform admins span companies and are never filtered."""
from flask import jsonify, request, session

from ..core import app, find_by_id, org_has_employee, org_has_project, org_has_task, TASKS_CSV, NOTES_CSV

ROLE_PREFIXES = (
    ('/api/taskvise/', {'platform_admin'}),
    ('/api/admin/', {'admin', 'platform_admin'}),
    ('/api/manager/', {'manager', 'hr', 'admin', 'platform_admin'}),
    ('/api/teamlead/', {'teamlead', 'manager', 'hr', 'admin', 'platform_admin'}),
)
PUBLIC_API = ('/api/auth/', '/api/system/')


def _deny(status, message):
    return jsonify({'error': message}), status


def _check_ids():
    args = request.view_args or {}
    me = str(session.get('user_id', '')).strip()
    role = session.get('role')

    employee_id = args.get('employee_id')
    if employee_id is not None and str(employee_id).strip() != me and not org_has_employee(employee_id):
        return _deny(404, 'Not found')

    project_id = args.get('project_id')
    if project_id is not None and not org_has_project(project_id):
        return _deny(404, 'Not found')

    task_id = args.get('task_id')
    if task_id is not None:
        task = find_by_id(TASKS_CSV, task_id)
        if not task or not org_has_task(task):
            return _deny(404, 'Not found')
        if role == 'employee' and str(task.get('assignee_id', '')).strip() != me:
            return _deny(403, 'That task is not yours')

    note_id = args.get('note_id')
    if note_id is not None:
        note = find_by_id(NOTES_CSV, note_id)
        author = str((note or {}).get('author_id') or '').strip()
        if not note or (author and not org_has_employee(author)):
            return _deny(404, 'Not found')
    return None


def _check_body():
    """Records named in a request body (assignee, project, owner, members) must be in the caller's company."""
    if request.method not in ('POST', 'PUT', 'PATCH'):
        return None
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return None
    for key in ('assignee_id', 'assignedTo', 'owner_id', 'employee_id', 'recipient_id'):
        value = body.get(key)
        if value and not org_has_employee(value):
            return _deny(403, 'That person is not in your organisation')
    for key in ('project_id', 'project'):
        value = body.get(key)
        if value and not org_has_project(value):
            return _deny(403, 'That project is not in your organisation')
    task_ref = body.get('task_id')
    if task_ref:
        task = find_by_id(TASKS_CSV, task_ref)
        if not task or not org_has_task(task):
            return _deny(404, 'Not found')
        if session.get('role') == 'employee' and str(task.get('assignee_id', '')).strip() != str(session.get('user_id', '')).strip():
            return _deny(403, 'That task is not yours')
    members = body.get('teamMembers') or body.get('team_members') or []
    if isinstance(members, str):
        members = [m for m in members.split(',') if m.strip()]
    if any(not org_has_employee(m) for m in members):
        return _deny(403, 'Everyone on a project must be in your organisation')
    return None


@app.before_request
def enforce_access_rules():
    path = request.path
    if not path.startswith('/api/') or path.startswith(PUBLIC_API) or request.method == 'OPTIONS':
        return None
    role = session.get('role')
    if 'user_id' not in session:
        return _deny(401, 'Sign in required')
    if role == 'platform_admin':
        return None
    for prefix, allowed in ROLE_PREFIXES:
        if path.startswith(prefix) and role not in allowed:
            return _deny(403, 'Not allowed for your role')
    return _check_ids() or _check_body()
