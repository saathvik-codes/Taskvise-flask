"""Leave follows the reporting line. Everyone below the top asks the next person up.

employee -> team lead (else manager) -> manager -> HR (else admin) -> HR -> admin
Someone above the requester in the same company (HR or admin) can also decide, never on their own request.
"""
import uuid
from datetime import date, datetime

from ..core import (
    EMP_CSV, LEAVE_CSV, LEAVE_FIELDNAMES, TEAMS_CSV, USERS_CSV, app, append_csv, create_notification, ensure_leave_data_integrity, find_by_id, get_team_record_for_user,
    jsonify, login_required, normalize_leave_status, normalize_role, org_has_employee, read_csv, request, session, update_by_id,
)

RANK = {'employee': 1, 'teamlead': 2, 'manager': 3, 'hr': 4, 'admin': 5}
TYPES = {'casual', 'sick', 'annual', 'unpaid', 'maternity', 'paternity', 'other', 'leave'}


def _users():
    return {str(u.get('id', '')).strip(): u for u in read_csv(USERS_CSV)}


def _role(user):
    return normalize_role((user or {}).get('role') or 'employee')


def _name(emp_by_id, uid):
    return (emp_by_id.get(str(uid)) or {}).get('name') or str(uid or '')


def approver_for(person_id, users, employees):
    """Who has to decide on this person's leave: the next level up that exists in their company."""
    person = users.get(str(person_id)) or {}
    role = _role(person)
    team = get_team_record_for_user(person_id, read_csv(TEAMS_CSV)) or {}
    lead = str(person.get('teamlead_id') or team.get('teamlead_id') or '').strip()
    manager = str(person.get('manager_id') or team.get('manager_id') or '').strip()

    def in_company(uid):
        return bool(uid) and str(uid) in users and org_has_employee(uid) and str(uid) != str(person_id)

    def someone(wanted):
        for uid, u in users.items():
            if _role(u) == wanted and in_company(uid) and str(uid) in employees:
                return uid
        return ''

    if role == 'employee':
        chain = [lead, manager, someone('hr'), someone('admin')]
    elif role == 'teamlead':
        chain = [manager, someone('hr'), someone('admin')]
    elif role == 'manager':
        chain = [someone('hr'), someone('admin')]
    elif role == 'hr':
        chain = [someone('admin')]
    else:
        chain = []
    return next((uid for uid in chain if in_company(uid)), '')


def _days(row):
    try:
        a = datetime.strptime(str(row.get('start_date'))[:10], '%Y-%m-%d').date()
        b = datetime.strptime(str(row.get('end_date'))[:10], '%Y-%m-%d').date()
        return max((b - a).days + 1, 0)
    except ValueError:
        return 0


def _shape(row, employees, users):
    out = dict(row)
    out['status'] = normalize_leave_status(row.get('status'))
    out['days'] = _days(row)
    out['employee_name'] = _name(employees, row.get('employee_id'))
    out['employee_role'] = _role(users.get(str(row.get('employee_id'))))
    approver = str(row.get('approver_id') or '').strip() or approver_for(row.get('employee_id'), users, employees)
    out['approver_id'] = approver
    out['approver_name'] = _name(employees, approver) if approver else 'No approver set up'
    out['decided_by_name'] = _name(employees, row.get('decided_by')) if row.get('decided_by') else ''
    return out


def _may_decide(actor_id, actor_role, row, users, employees):
    if str(row.get('employee_id')) == str(actor_id):
        return False
    if not org_has_employee(row.get('employee_id')):
        return False
    approver = str(row.get('approver_id') or '').strip() or approver_for(row.get('employee_id'), users, employees)
    if approver and approver == str(actor_id):
        return True
    return RANK.get(actor_role, 0) >= RANK['hr'] and RANK.get(actor_role, 0) > RANK.get(_role(users.get(str(row.get('employee_id')))), 0)


@app.route('/api/leave/mine')
@login_required
def api_leave_mine():
    users = _users()
    employees = {str(e.get('id')): e for e in read_csv(EMP_CSV)}
    me = str(session.get('user_id'))
    rows = [_shape(r, employees, users) for r in ensure_leave_data_integrity() if str(r.get('employee_id')) == me]
    rows.sort(key=lambda r: str(r.get('applied_at')), reverse=True)
    approver = approver_for(me, users, employees)
    return jsonify({'requests': rows, 'approver': {'id': approver, 'name': _name(employees, approver), 'role': _role(users.get(approver))} if approver else None,
                    'summary': {
                        'pending': sum(1 for r in rows if r['status'] == 'pending'),
                        'approvedDays': sum(r['days'] for r in rows if r['status'] == 'approved' and str(r.get('start_date'))[:4] == str(date.today().year)),
                    }})


@app.route('/api/leave/request', methods=['POST'])
@login_required
def api_leave_request():
    role = _role({'role': session.get('role')})
    if role in ('platform_admin', 'admin'):
        return jsonify({'error': 'Admins are at the top of the chain and have no one to ask'}), 400
    users = _users()
    employees = {str(e.get('id')): e for e in read_csv(EMP_CSV)}
    me = str(session.get('user_id'))
    data = request.get_json(silent=True) or {}
    try:
        start = datetime.strptime(str(data.get('startDate') or data.get('start_date') or '')[:10], '%Y-%m-%d').date()
        end = datetime.strptime(str(data.get('endDate') or data.get('end_date') or '')[:10], '%Y-%m-%d').date()
    except ValueError:
        return jsonify({'error': 'Choose a start and an end date'}), 400
    if end < start:
        return jsonify({'error': 'The end date is before the start date'}), 400
    if (end - start).days > 120:
        return jsonify({'error': 'Leave longer than 120 days needs a conversation first'}), 400
    reason = str(data.get('reason') or '').strip()
    if not reason:
        return jsonify({'error': 'Add a short reason'}), 400
    kind = str(data.get('type') or 'casual').strip().lower()
    kind = kind if kind in TYPES else 'other'
    for r in ensure_leave_data_integrity():
        if str(r.get('employee_id')) == me and normalize_leave_status(r.get('status')) in ('pending', 'approved') and not (end < date.fromisoformat(str(r.get('start_date'))[:10]) or start > date.fromisoformat(str(r.get('end_date'))[:10])):
            return jsonify({'error': 'You already have leave that overlaps these dates'}), 409
    approver = approver_for(me, users, employees)
    if not approver:
        return jsonify({'error': 'There is nobody above you to approve this yet. Ask your admin to set up your reporting line.'}), 409
    row = {'id': str(uuid.uuid4()), 'employee_id': me, 'start_date': start.isoformat(), 'end_date': end.isoformat(), 'reason': reason, 'type': kind, 'status': 'pending',
           'applied_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'approver_id': approver, 'decided_by': '', 'decided_at': '', 'decision_note': ''}
    append_csv(LEAVE_CSV, row, LEAVE_FIELDNAMES)
    create_notification(approver, 'Leave request to review', f"{_name(employees, me)} asked for {kind} leave from {row['start_date']} to {row['end_date']} ({(end - start).days + 1} days).", 'leave')
    return jsonify({'ok': True, 'id': row['id'], 'approver': _name(employees, approver)})


@app.route('/api/leave/cancel', methods=['POST'])
@login_required
def api_leave_cancel():
    data = request.get_json(silent=True) or {}
    row = find_by_id(LEAVE_CSV, data.get('id'))
    if not row or str(row.get('employee_id')) != str(session.get('user_id')):
        return jsonify({'error': 'Not found'}), 404
    if normalize_leave_status(row.get('status')) != 'pending':
        return jsonify({'error': 'Only requests that are still pending can be withdrawn'}), 409
    update_by_id(LEAVE_CSV, row['id'], {'status': 'cancelled', 'decided_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S')}, LEAVE_FIELDNAMES)
    return jsonify({'ok': True})


@app.route('/api/leave/inbox')
@login_required
def api_leave_inbox():
    """Requests waiting on me, plus what I have already decided."""
    role = _role({'role': session.get('role')})
    if RANK.get(role, 0) < RANK['teamlead']:
        return jsonify({'requests': [], 'counts': {'pending': 0}})
    users = _users()
    employees = {str(e.get('id')): e for e in read_csv(EMP_CSV)}
    me = str(session.get('user_id'))
    rows = [_shape(r, employees, users) for r in ensure_leave_data_integrity() if _may_decide(me, role, r, users, employees)]
    rows.sort(key=lambda r: (r['status'] != 'pending', str(r.get('applied_at'))), reverse=False)
    return jsonify({'requests': rows, 'counts': {'pending': sum(1 for r in rows if r['status'] == 'pending')}})


@app.route('/api/leave/decide', methods=['POST'])
@login_required
def api_leave_decide():
    role = _role({'role': session.get('role')})
    data = request.get_json(silent=True) or {}
    decision = normalize_leave_status(data.get('status'))
    if decision not in ('approved', 'rejected'):
        return jsonify({'error': 'Choose approve or reject'}), 400
    row = find_by_id(LEAVE_CSV, data.get('id'))
    users = _users()
    employees = {str(e.get('id')): e for e in read_csv(EMP_CSV)}
    if not row or not org_has_employee(row.get('employee_id')):
        return jsonify({'error': 'Not found'}), 404
    me = str(session.get('user_id'))
    if not _may_decide(me, role, row, users, employees):
        return jsonify({'error': 'This request is not yours to decide'}), 403
    if normalize_leave_status(row.get('status')) != 'pending':
        return jsonify({'error': 'This request has already been decided'}), 409
    note = str(data.get('note') or '').strip()[:300]
    update_by_id(LEAVE_CSV, row['id'], {'status': decision, 'decided_by': me, 'decided_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'decision_note': note}, LEAVE_FIELDNAMES)
    create_notification(row.get('employee_id'), f'Leave request {decision}',
                        f"{_name(employees, me)} {decision} your {str(row.get('type') or 'leave')} leave ({row.get('start_date')} to {row.get('end_date')}).{(' Note: ' + note) if note else ''}", 'leave')
    return jsonify({'ok': True})
