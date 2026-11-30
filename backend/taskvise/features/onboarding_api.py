"""Onboarding with an organisation hierarchy.

A person either sets up a NEW company (and becomes its administrator) or JOINS an existing one with that company's join code,
choosing who they report to. Companies are isolated from each other (see org_guard), so the company chosen here decides
exactly what a person can ever see."""
import hmac
import secrets
import uuid

from ..core import (
    EMP_CSV, SETTINGS_CSV, SETTINGS_FIELDNAMES, TEAM_FIELDNAMES, TEAMS_CSV, USER_FIELDNAMES, USERS_CSV,
    app, append_csv, datetime, generate_password_hash, generate_secure_password, get_next_workforce_id,
    jsonify, login_required, merge_fieldnames, org_company_name, persist_workforce_profile, read_csv, request, session,
    update_by_id, _session_user_payload, _start_user_session,
)


def _key(value):
    return str(value or '').strip().lower()


def _company_exists(name):
    return any(_key(e.get('company')) == _key(name) for e in read_csv(EMP_CSV))


def _canonical_company(name):
    return next((str(e.get('company')).strip() for e in read_csv(EMP_CSV) if _key(e.get('company')) == _key(name)), str(name).strip())


def join_code_for(company, create=True):
    rows = read_csv(SETTINGS_CSV)
    marker = 'company:' + _key(company)
    row = next((r for r in rows if r.get('user_id') == marker), None)
    if row and row.get('join_code'):
        return row['join_code']
    if not create:
        return None
    code = ''.join(c for c in secrets.token_urlsafe(9).upper() if c.isalnum())[:8]
    fields = merge_fieldnames(rows, list(SETTINGS_FIELDNAMES) + ['company_name', 'join_code'])
    if row:
        update_by_id(SETTINGS_CSV, row['id'], {'join_code': code, 'company_name': company}, fields)
    else:
        append_csv(SETTINGS_CSV, {'id': str(uuid.uuid4()), 'user_id': marker, 'company_name': company, 'join_code': code}, fields)
    return code


def _managers_of(company):
    roles = {str(u.get('id')): str(u.get('role') or '').lower() for u in read_csv(USERS_CSV)}
    out = []
    for e in read_csv(EMP_CSV):
        if _key(e.get('company')) == _key(company) and roles.get(str(e.get('id'))) in ('manager', 'teamlead', 'hr', 'admin'):
            out.append({'id': e.get('id'), 'name': e.get('name'), 'position': e.get('position'), 'role': roles.get(str(e.get('id')))})
    return sorted(out, key=lambda m: ({'manager': 0, 'teamlead': 1, 'hr': 2, 'admin': 3}.get(m['role'], 4), m['name'] or ''))


class SignupError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def _verify_join(company, code):
    if not company or not _company_exists(company):
        raise SignupError('We could not find that company. Check the name with your administrator.', 404)
    expected = join_code_for(_canonical_company(company))
    if not code or not hmac.compare_digest(str(code).strip().upper(), str(expected).upper()):
        raise SignupError('That join code is not right. Ask your administrator for the current code.', 403)
    return _canonical_company(company)


def _create_person(*, name, email, phone, designation, department, skills, avatar, data):
    """Create the account for either path and return (user_row, employee_row, join_code or None)."""
    mode = 'new' if data.get('mode') == 'new' else 'join'
    users = read_csv(USERS_CSV)
    if any(_key(u.get('username')) == _key(email) for u in users):
        raise SignupError('An account with this email already exists', 409)
    role, company, code_out = 'employee', '', None
    team = None
    manager_id = ''
    if mode == 'new':
        company = str(data.get('companyName') or '').strip()
        if len(company) < 2:
            raise SignupError('Enter your company name')
        if _company_exists(company):
            raise SignupError('A company with that name already exists. Use its join code to join it.', 409)
        role = 'admin'
    else:
        company = _verify_join(str(data.get('company') or '').strip(), data.get('code'))
        manager_id = str(data.get('managerId') or '').strip()
        if manager_id:
            allowed = {m['id'] for m in _managers_of(company)}
            if manager_id not in allowed:
                raise SignupError('Pick someone from your company to report to')
            team = next((t for t in read_csv(TEAMS_CSV) if str(t.get('manager_id')) == manager_id or str(t.get('teamlead_id')) == manager_id), None)
    new_id = get_next_workforce_id(users, read_csv(EMP_CSV))
    now_text = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    user_row = {'id': new_id, 'username': email, 'password_hash': generate_password_hash(generate_secure_password()), 'full_name': name,
                'role': role, 'created_at': now_text, 'is_active': 'true'}
    if team:
        user_row.update({'team_id': team.get('id'), 'team_name': team.get('name'), 'manager_id': team.get('manager_id'), 'teamlead_id': team.get('teamlead_id')})
    employee_row = {'id': new_id, 'name': name, 'email': email, 'position': designation, 'department': department, 'company': company, 'join_date': now_text,
                    'phone': phone, 'skills': skills, 'location': '', 'last_login': '', 'password_last_changed': now_text, 'avatar_url': avatar,
                    'status': 'active', 'productivity': '0'}
    persist_workforce_profile(user_row, employee_row, sync_org=False)
    if team:
        members = [m for m in str(team.get('member_ids') or '').split(',') if m.strip()] + [new_id]
        update_by_id(TEAMS_CSV, team['id'], {'member_ids': ','.join(members)}, list(TEAM_FIELDNAMES))
    if mode == 'new':
        code_out = join_code_for(company)
    return user_row, employee_row, code_out


def _skills(value):
    return ', '.join(str(x).strip() for x in value if str(x).strip()) if isinstance(value, list) else str(value or '').strip()


@app.route('/api/auth/company/check', methods=['POST'])
def api_auth_company_check():
    data = request.get_json(silent=True) or {}
    try:
        company = _verify_join(str(data.get('company') or '').strip(), data.get('code'))
    except SignupError as exc:
        return jsonify({'error': exc.message}), exc.status
    return jsonify({'company': company, 'managers': _managers_of(company)})


@app.route('/api/auth/signup', methods=['POST'])
def api_auth_signup():
    data = request.get_json(silent=True) or {}
    required = ['fullName', 'email', 'phone', 'designation', 'department']
    if not all(str(data.get(k) or '').strip() for k in required) or not _skills(data.get('skills')):
        return jsonify({'error': 'Please fill in every field, including at least one skill'}), 400
    try:
        user, _employee, join_code = _create_person(
            name=str(data['fullName']).strip(), email=str(data['email']).strip().lower(), phone=str(data['phone']).strip(),
            designation=str(data['designation']).strip(), department=str(data['department']).strip(), skills=_skills(data.get('skills')), avatar='', data=data)
    except SignupError as exc:
        return jsonify({'error': exc.message}), exc.status
    # the first password is generated once and shown once; people change it from their profile
    password = generate_secure_password()
    update_by_id(USERS_CSV, user['id'], {'password_hash': generate_password_hash(password)}, list(USER_FIELDNAMES))
    return jsonify({'credentials': {'employeeId': user['id'], 'name': user['full_name'], 'username': user['username'], 'password': password,
                                    'role': user['role'], 'joinCode': join_code}}), 201


@app.route('/api/auth/google-onboarding', methods=['POST'])
def api_auth_google_onboarding():
    profile = session.get('google_profile')
    if not profile:
        return jsonify({'error': 'Your Google sign-in expired. Please start again.'}), 400
    data = request.get_json(silent=True) or {}
    if not (str(data.get('designation') or '').strip() and str(data.get('department') or '').strip() and _skills(data.get('skills'))):
        return jsonify({'error': 'Designation, department and at least one skill are required'}), 400
    try:
        user, _employee, join_code = _create_person(
            name=profile.get('full_name', ''), email=profile.get('email', ''), phone=str(data.get('phone') or '').strip(),
            designation=str(data['designation']).strip(), department=str(data['department']).strip(), skills=_skills(data.get('skills')),
            avatar=profile.get('picture', ''), data=data)
    except SignupError as exc:
        return jsonify({'error': exc.message}), exc.status
    session.pop('google_profile', None)
    _start_user_session(user)
    return jsonify({'user': _session_user_payload(), 'joinCode': join_code})


# ---- the administrator's view of their own company ----
@app.route('/api/admin/company')
@login_required
def api_admin_company():
    company = org_company_name()
    people = [e for e in read_csv(EMP_CSV) if _key(e.get('company')) == _key(company)]
    return jsonify({'name': company, 'joinCode': join_code_for(company) if company else None, 'people': len(people)})


@app.route('/api/admin/company/regenerate-code', methods=['POST'])
@login_required
def api_admin_company_regenerate():
    company = org_company_name()
    if not company:
        return jsonify({'error': 'No company on this account'}), 400
    rows = read_csv(SETTINGS_CSV)
    marker = 'company:' + _key(company)
    row = next((r for r in rows if r.get('user_id') == marker), None)
    if row:
        update_by_id(SETTINGS_CSV, row['id'], {'join_code': ''}, merge_fieldnames(rows, list(SETTINGS_FIELDNAMES) + ['company_name', 'join_code']))
    return jsonify({'name': company, 'joinCode': join_code_for(company)})
