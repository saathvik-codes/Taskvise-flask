"""Read-only insight endpoints used by the web app: admin analytics and skill gaps, payroll, skill coverage."""
from collections import Counter

from ..core import (
    DEPARTMENT_SKILL_BASELINES,
    app,
    build_admin_analytics_payload,
    build_admin_skill_gap_payload,
    get_manager_data,
    jsonify,
    load_employees,
    load_projects,
    load_tasks,
    login_required,
    org_has_employee,
    org_has_project,
    org_has_task,
    session,
    split_skills,
)


def _org_rows():
    employees = [e for e in load_employees() if org_has_employee(e.get('id'))]
    projects = [p for p in load_projects() if org_has_project(p.get('id'))]
    tasks = [t for t in load_tasks() if org_has_task(t)]
    return employees, projects, tasks


@app.route('/api/admin/analytics')
@login_required
def api_admin_analytics():
    return jsonify(build_admin_analytics_payload(*_org_rows()))


@app.route('/api/admin/skill-gap')
@login_required
def api_admin_skill_gap():
    return jsonify(build_admin_skill_gap_payload(*_org_rows()))


@app.route('/api/manager/payments')
@login_required
def api_manager_payments():
    data = get_manager_data(session['user_id'])
    payments = data.get('payments', [])
    total = sum(float(p.get('amount') or p.get('net_pay') or 0) for p in payments)
    return jsonify({'payments': payments, 'total': total, 'teams': data.get('teams', [])})


def _skill_coverage(employees):
    """Who has which skill, and which baseline skills of each department nobody (or only one person) covers."""
    by_department = {}
    for person in employees:
        by_department.setdefault(str(person.get('department') or 'Other').strip() or 'Other', []).append(person)
    departments = []
    for department, people in sorted(by_department.items()):
        counts = Counter(skill.strip().title() for person in people for skill in split_skills(person.get('skills', '')) if skill.strip())
        baseline = DEPARTMENT_SKILL_BASELINES.get(department.strip().lower(), [])
        gaps = [{'skill': skill, 'people': counts.get(skill.title(), 0)} for skill in baseline if counts.get(skill.title(), 0) <= 1]
        suggestions = []
        for person in people:
            have = {skill.strip().title() for skill in split_skills(person.get('skills', ''))}
            missing = [skill for skill in baseline if skill.title() not in have]
            if missing:
                suggestions.append({'id': person.get('id'), 'name': person.get('name'), 'learn': missing[:3]})
        departments.append({
            'department': department, 'people': len(people), 'baseline': baseline,
            'top_skills': [{'skill': k, 'people': v} for k, v in counts.most_common(8)], 'gaps': gaps, 'suggestions': suggestions[:8],
        })
    return departments


@app.route('/api/manager/skills')
@app.route('/api/teamlead/skills')
@login_required
def api_skill_coverage():
    data = get_manager_data(session['user_id'])
    return jsonify({'departments': _skill_coverage(data.get('employees', []))})
