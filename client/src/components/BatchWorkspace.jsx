import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadFile, mailNote } from '../api.js';
import LineIcon from './LineIcon.jsx';
import Markdown from './Markdown.jsx';
import Empty from './Empty.jsx';
import ContactButtons from './ContactButtons.jsx';
import { checkInMessage } from '../contactLinks.js';
import { AnnouncementForm, SessionForm, BulkSessionForm, SessionEditForm, AssignmentForm, DRIVE_TYPES } from './BatchForms.jsx';
import { Attendance, Submissions } from './BatchGrading.jsx';
import { ShowcasePanel } from './Showcase.jsx';

// Re-exported from its new home in BatchForms.jsx so this module's public
// shape is unchanged for anything that imported it from here.
export { DRIVE_TYPES };

const dueLabel = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Shared batch detail used by admin + mentor.
// - admin mode: assign mentor, enroll student, schedule sessions.
// - mentor mode: schedule sessions, mark attendance, set assignments, grade.
export default function BatchWorkspace({ batchId, mode }) {
  const [batch, setBatch] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [assignments, setAssignments] = useState([]);
  // Rows the batch's work set retired (kept for the hand-ins on them): hidden
  // unless asked for, so the list is the work this batch actually sets.
  const [retiredCount, setRetiredCount] = useState(0);
  const [showRetired, setShowRetired] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [gradebook, setGradebook] = useState(null);
  const [msg, setMsg] = useState('');
  const [newStudent, setNewStudent] = useState(null); // { email, password } if an account was auto-created
  const [allMentors, setAllMentors] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [pickMentor, setPickMentor] = useState('');
  const [pickStudent, setPickStudent] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');

  const loadBatch = () => api(`/batches/${batchId}`).then((d) => setBatch(d.batch)).catch(() => {});
  const loadSessions = () => api(`/sessions?batchId=${batchId}`).then((d) => setSessions(d.sessions || [])).catch(() => {});
  const loadAssignments = (retired = showRetired) => api(`/assignments?batchId=${batchId}${retired ? '&retired=1' : ''}`)
    .then((d) => { setAssignments(d.assignments || []); setRetiredCount(d.retired || 0); }).catch(() => {});
  const loadPeople = () => {
    api('/users?role=mentor').then((d) => setAllMentors(d.users || [])).catch(() => {});
    api('/users?role=student').then((d) => setAllStudents(d.users || [])).catch(() => {});
  };
  const loadAnnouncements = () => api(`/announcements?batchId=${batchId}`).then((d) => setAnnouncements(d.announcements || [])).catch(() => {});
  const loadGradebook = () => api(`/grades/batch/${batchId}`).then(setGradebook).catch(() => setGradebook(null));
  useEffect(() => { loadBatch(); loadSessions(); loadAssignments(); loadAnnouncements(); loadGradebook(); }, [batchId]);
  useEffect(() => { if (mode === 'admin') loadPeople(); }, [mode]);

  // The programme's session and week titles, to prefill the bulk scheduler (admin only).
  const [outline, setOutline] = useState({ titles: [], weeks: [] });
  useEffect(() => {
    if (mode !== 'admin') return;
    api(`/sessions/outline?batchId=${batchId}`)
      .then((d) => setOutline({ titles: d.titles || [], weeks: d.weeks || [] }))
      .catch(() => setOutline({ titles: [], weeks: [] }));
  }, [mode, batchId]);

  const [editingId, setEditingId] = useState(''); // session whose edit form is open

  // Long lists are narrowed by a drop-down rather than scrolled. Classes open
  // on what is ahead (a past class is one click away, for its recording);
  // assignments on everything, folded to one line each.
  const [sessView, setSessView] = useState('upcoming');
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const isAhead = (s) => new Date(s.startsAt) >= dayStart;
  const sessCounts = { upcoming: sessions.filter(isAhead).length, past: sessions.filter((s) => !isAhead(s)).length };
  const shownSessions = sessView === 'all' ? sessions
    : sessions.filter((s) => (sessView === 'upcoming' ? isAhead(s) : !isAhead(s)));

  // Assignments group the way the syllabus does ("Session 01", "Week 3",
  // "Portfolio projects"), in programme order.
  const [asgGroup, setAsgGroup] = useState('all');
  const [openAsg, setOpenAsg] = useState('');
  const asgGroups = useMemo(() => {
    const by = new Map();
    for (const a of assignments) {
      const label = a.groupLabel || (a.week ? `Week ${a.week}` : a.type === 'project' ? 'Projects' : 'Other');
      if (!by.has(label)) by.set(label, { key: label, label, order: a.week ?? 999, items: [] });
      by.get(label).items.push(a);
    }
    return [...by.values()].sort((x, y) => x.order - y.order || x.label.localeCompare(y.label));
  }, [assignments]);
  const shownAssignments = asgGroup === 'all' ? assignments
    : asgGroups.find((g) => g.key === asgGroup)?.items || assignments;

  async function removeSession(s) {
    if (!window.confirm(`Remove "${s.title}"? Any attendance recorded for it is removed too.`)) return;
    await act(() => api(`/sessions/${s._id}`, { method: 'DELETE' }).then(loadSessions), 'Session removed');
  }

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  async function act(fn, okMsg) { try { await fn(); flash(okMsg); } catch (e) { flash(e.message); } }

  async function assignMentor() {
    const m = allMentors.find((x) => x.id === pickMentor);
    if (!m) return;
    await act(() => api(`/batches/${batchId}/mentors`, { method: 'POST', body: { email: m.email } }).then(() => { setPickMentor(''); loadBatch(); }), 'Mentor assigned');
  }
  async function enrolExisting() {
    const s = allStudents.find((x) => x.id === pickStudent);
    if (!s) return;
    await act(() => api(`/batches/${batchId}/students`, { method: 'POST', body: { email: s.email } }).then(() => { setPickStudent(''); loadBatch(); }), 'Student enrolled');
  }
  async function enrolNew(e) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setNewStudent(null);
    try {
      const res = await api(`/batches/${batchId}/students`, { method: 'POST', body: { email: newEmail, fullName: newName } });
      setNewEmail('');
      setNewName('');
      loadBatch();
      if (res.created) { setNewStudent({ email: res.user.email, password: res.tempPassword, emailed: res.emailed, error: res.error }); loadPeople(); }
      else flash('Student enrolled');
    } catch (e2) { flash(e2.message); }
  }
  async function removeMember(userId) {
    await act(() => api(`/batches/${batchId}/members/${userId}`, { method: 'DELETE' }).then(loadBatch), 'Removed');
  }

  // Admin course-block: hide THIS batch from one member (they keep the rest of
  // their LMS). Toggles the batch id in the user's blocked.batchIds set.
  const courseBlocked = (u) => ((u.blocked?.batchIds) || []).map(String).includes(String(batchId));
  async function toggleCourseBlock(u) {
    const ids = new Set(((u.blocked?.batchIds) || []).map(String));
    const wasBlocked = ids.has(String(batchId));
    if (wasBlocked) ids.delete(String(batchId)); else ids.add(String(batchId));
    await act(
      () => api(`/users/${u._id}/blocks`, { method: 'PATCH', body: { batchIds: [...ids] } }).then(loadBatch),
      wasBlocked ? 'Course unblocked for member' : 'Course blocked for member',
    );
  }

  if (!batch) return <div className="skeleton-stack"><div className="skeleton-row" /><div className="skeleton-row tall" /><div className="skeleton-row tall" /></div>;

  // Admin gets every mentor power (the backend already allows it) plus
  // admin-only member management and moderation.
  const canManage = mode === 'mentor' || mode === 'admin';

  const availableMentors = allMentors.filter((m) => !batch.mentorIds.some((bm) => bm._id === m.id));
  const availableStudents = allStudents.filter((s) => !batch.studentIds.some((bs) => bs._id === s.id));

  return (
    <div className="stack batch-ws">
      <div className="ws-head">
        <div>
          <h2 style={{ margin: 0 }}>{batch.name}</h2>
          <div className="ws-tags">
            {batch.programId?.title && <span className="badge badge-mentor">{batch.programId.title}</span>}
            <span className="badge badge-muted">{batch.status}</span>
          </div>
        </div>
        <div className="row">
          {msg && <span className="ws-flash">{msg}</span>}
          {mode === 'admin' && (
            <button className="btn sm ghost" onClick={() => downloadFile(`/reports/batch/${batchId}`)}>Batch report (CSV)</button>
          )}
        </div>
      </div>

      {/* Roster */}
      <section className="panel">
        <h3 className="ws-h3">Roster</h3>
        <div className="roster">
          <div className="roster-col">
            <div className="roster-col-head">Mentors <span className="roster-n">{batch.mentorIds.length}</span></div>
            {mode === 'admin' ? (
              <div className="member-list">
                {batch.mentorIds.map((m) => (
                  <MemberRow
                    key={m._id}
                    user={m}
                    kind="mentor"
                    href={`/app/mentors/${m._id}`}
                    blocked={courseBlocked(m)}
                    onToggleBlock={() => toggleCourseBlock(m)}
                    onRemove={() => removeMember(m._id)}
                  />
                ))}
                {batch.mentorIds.length === 0 && <p className="muted roster-empty">No mentors assigned.</p>}
              </div>
            ) : (
              <div className="chips">
                {batch.mentorIds.map((m) => (
                  <span key={m._id} className="chip"><span className="chip-av chip-av-m">{(m.fullName || m.email)[0].toUpperCase()}</span>{m.fullName || m.email}</span>
                ))}
                {batch.mentorIds.length === 0 && <p className="muted roster-empty">No mentors assigned.</p>}
              </div>
            )}
          </div>
          <div className="roster-col">
            <div className="roster-col-head">Students <span className="roster-n">{batch.studentIds.length}</span></div>
            {mode === 'admin' ? (
              <div className="member-list">
                {batch.studentIds.map((s) => (
                  <MemberRow
                    key={s._id}
                    user={s}
                    kind="student"
                    href={`/app/students/${s._id}`}
                    blocked={courseBlocked(s)}
                    onToggleBlock={() => toggleCourseBlock(s)}
                    onRemove={() => removeMember(s._id)}
                  />
                ))}
                {batch.studentIds.length === 0 && <p className="muted roster-empty">No students enrolled yet.</p>}
              </div>
            ) : (
              <div className="chips">
                {batch.studentIds.map((s) => (
                  <span key={s._id} className="chip"><span className="chip-av">{(s.fullName || s.email)[0].toUpperCase()}</span>{s.fullName || s.email}</span>
                ))}
                {batch.studentIds.length === 0 && <p className="muted roster-empty">No students enrolled yet.</p>}
              </div>
            )}
          </div>
        </div>

        {mode === 'admin' && (
          <>
            <div className="roster-controls">
              <div className="rc-card">
                <label>Assign a mentor</label>
                <select className="rc-select" value={pickMentor} onChange={(e) => setPickMentor(e.target.value)}>
                  <option value="">Choose a mentor…</option>
                  {availableMentors.map((m) => <option key={m.id} value={m.id}>{m.full_name || m.email}</option>)}
                </select>
                <button className="btn sm rc-btn" onClick={assignMentor} disabled={!pickMentor}>Assign mentor</button>
              </div>

              <div className="rc-card">
                <label>Enrol an existing student</label>
                <select className="rc-select" value={pickStudent} onChange={(e) => setPickStudent(e.target.value)}>
                  <option value="">Choose a student…</option>
                  {availableStudents.map((s) => <option key={s.id} value={s.id}>{s.full_name || s.email}</option>)}
                </select>
                <button className="btn sm rc-btn" onClick={enrolExisting} disabled={!pickStudent}>Enrol student</button>
              </div>

              <div className="rc-card">
                <label>New paid student</label>
                <form className="rc-form" onSubmit={enrolNew}>
                  <input className="rc-input" placeholder="Full name" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  <input className="rc-input" type="email" placeholder="Email they enrolled with" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                  <button className="btn sm ghost rc-btn">Create &amp; enrol</button>
                </form>
              </div>
            </div>

            {newStudent && (
              <div className="tempbox">
                <div className="tempbox-line"><span className="tempbox-ic"><LineIcon name="check" size={16} /></span><span>New student account created for <strong>{newStudent.email}</strong>, temp password: <code>{newStudent.password}</code>. {mailNote(newStudent)}</span></div>
                <div className="muted">Share these; they'll set their own password on first login.</div>
              </div>
            )}
          </>
        )}
      </section>

      {mode === 'admin' && (
        <ClassDrive
          key={batch._id}
          current={batch.classDriveUrl}
          onSave={(classDriveUrl) => act(() => api(`/batches/${batchId}`, { method: 'PATCH', body: { classDriveUrl } }).then(loadBatch), classDriveUrl ? 'Class Drive saved' : 'Class Drive removed')}
        />
      )}

      {/* Announcements */}
      <section className="panel">
        <h3 className="h3-ic"><LineIcon name="megaphone" size={17} /> Announcements</h3>
        {canManage && (
          <AnnouncementForm onPost={(body) => act(() => api('/announcements', { method: 'POST', body: { batchId, ...body } }).then(loadAnnouncements), 'Announcement posted, students notified')} />
        )}
        {announcements.map((a) => (
          <div key={a._id} className="assignment">
            <div className="row"><strong>{a.title}</strong><span className="muted">{new Date(a.createdAt).toLocaleDateString()}</span></div>
            {a.body && <p className="muted" style={{ marginTop: 4 }}>{a.body}</p>}
          </div>
        ))}
        {announcements.length === 0 && <Empty inline icon="forum" title="No announcements yet." hint="Anything you post here reaches every student in the batch." />}
      </section>

      {/* Sessions, with Zoom link */}
      <section className="panel">
        <h3>Sessions & Zoom links</h3>
        {mode === 'admin' && (
          <>
            <SessionForm onAdd={(body) => act(() => api('/sessions', { method: 'POST', body: { batchId, ...body } }).then(loadSessions), 'Session scheduled')} />
            {/* Throws on failure so the form can keep the admin's input and show why. */}
            <BulkSessionForm
              outline={outline.titles}
              weeks={outline.weeks}
              onCreate={(body) => api('/sessions/bulk', { method: 'POST', body: { batchId, ...body } }).then((r) => { loadSessions(); flash(`${r.sessions.length} sessions scheduled`); })}
            />
          </>
        )}
        {sessions.length > 0 && (
          <div className="list-filter">
            <label>
              <span className="muted">Show</span>
              <select value={sessView} onChange={(e) => setSessView(e.target.value)}>
                <option value="upcoming">Today &amp; upcoming ({sessCounts.upcoming})</option>
                <option value="past">Past ({sessCounts.past})</option>
                <option value="all">All ({sessions.length})</option>
              </select>
            </label>
          </div>
        )}
        <div className="session-list">
          {shownSessions.map((s) => {
            const d = new Date(s.startsAt);
            return (
              <div key={s._id} className="session-row">
                <div className="session-date">
                  <span className="session-date-d">{d.getDate()}</span>
                  <span className="session-date-m">{d.toLocaleString([], { month: 'short' })}</span>
                </div>
                <div className="session-info">
                  <strong>{s.title}</strong>
                  <div className="session-sub">
                    <span className="muted">{d.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    {s.joinUrl
                      ? <a href={s.joinUrl} target="_blank" rel="noreferrer" className="zoom-link"><LineIcon name="video" size={14} /> Join Zoom</a>
                      : <span className="muted">No link yet</span>}
                  </div>
                </div>
                <Attendance session={s} students={batch.studentIds} onDone={() => flash('Attendance saved')} />
                {mode === 'admin' && editingId !== s._id && (
                  <>
                    <button type="button" className="btn sm ghost" onClick={() => setEditingId(s._id)}>{s.joinUrl ? 'Edit' : 'Add link'}</button>
                    <button type="button" className="btn sm ghost" title="Remove this session" onClick={() => removeSession(s)}>Remove</button>
                  </>
                )}
                {mode === 'admin' && editingId === s._id && (
                  <SessionEditForm
                    session={s}
                    onCancel={() => setEditingId('')}
                    onSave={(body) => api(`/sessions/${s._id}`, { method: 'PATCH', body }).then(() => { setEditingId(''); loadSessions(); flash('Session updated'); })}
                  />
                )}
              </div>
            );
          })}
          {sessions.length > 0 && shownSessions.length === 0 && (
            <Empty inline icon="webinar" title={sessView === 'upcoming' ? 'No classes ahead.' : 'No past classes yet.'} hint="Pick another view above." />
          )}
          {sessions.length === 0 && (
            <Empty
              inline
              icon="webinar"
              title="No sessions yet."
              hint={mode === 'admin' ? 'Schedule one above. Students and mentors see it and join from there.' : 'The admin schedules Zoom classes for this batch. They will appear here to join.'}
            />
          )}
        </div>
      </section>

      {/* Assignments + grading (mentor) */}
      <section className="panel">
        <h3>Assignments & Projects</h3>
        {canManage && (
          <AssignmentForm onAdd={(body) => act(() => api('/assignments', { method: 'POST', body: { batchId, ...body } }).then(() => loadAssignments()), 'Assignment created')} />
        )}
        {assignments.length > 0 && (
          <div className="list-filter">
            <label>
              <span className="muted">Show</span>
              <select value={asgGroup} onChange={(e) => { setAsgGroup(e.target.value); setOpenAsg(''); }}>
                <option value="all">All ({assignments.length})</option>
                {asgGroups.map((g) => <option key={g.key} value={g.key}>{g.label} ({g.items.length})</option>)}
              </select>
            </label>
            <span className="muted">Click one to open its brief and submissions.</span>
            {retiredCount > 0 && (
              <button type="button" className="btn ghost sm" onClick={() => { const next = !showRetired; setShowRetired(next); setOpenAsg(''); loadAssignments(next); }}>
                {showRetired ? `Hide the ${retiredCount} old assignment${retiredCount === 1 ? '' : 's'}` : `Show ${retiredCount} old assignment${retiredCount === 1 ? '' : 's'} (replaced by this batch's set, kept for their hand-ins)`}
              </button>
            )}
          </div>
        )}
        {shownAssignments.map((a) => {
          const isOpen = openAsg === a._id;
          return (
            <div key={a._id} className={`assignment asg-fold ${isOpen ? 'is-open' : ''}`}>
              <button type="button" className="assignment-head asg-toggle" onClick={() => setOpenAsg(isOpen ? '' : a._id)} aria-expanded={isOpen}>
                <strong>{a.title}</strong>
                <span className={`badge ${a.type === 'project' ? 'badge-mentor' : ''}`}>{a.type}</span>
                {a.retired && <span className="badge" title="Replaced by this batch's work set. Kept for the hand-ins on it; students do not see it.">old</span>}
                {a.startDate && <span className="assignment-due"><LineIcon name="clock" size={13} /> Opens {dueLabel(a.startDate)}</span>}
                {a.dueDate && <span className="assignment-due"><LineIcon name="clock" size={13} /> Due {dueLabel(a.dueDate)}</span>}
                <span className="spacer" />
                <span className="grade-sum-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen && (
                <>
                  {(a.requiredDriveTypes || []).length > 0 && (
                    <div className="assignment-reqs">
                      <span className="muted">Requires in Drive folder:</span>
                      {a.requiredDriveTypes.map((t) => (
                        <span key={t} className="badge badge-muted">{DRIVE_TYPES.find((d) => d.key === t)?.label || t}</span>
                      ))}
                    </div>
                  )}
                  {a.description && <div className="assignment-desc"><Markdown text={a.description} /></div>}
                </>
              )}
              {/* Submissions stay reachable from the closed row: grading is
                  the everyday job, the brief is the occasional one. */}
              {canManage && <Submissions assignmentId={a._id} />}
            </div>
          );
        })}
        {assignments.length === 0 && <Empty inline icon="grades" title="No assignments yet." hint="Set one above. Students submit a Drive folder, which is checked automatically." />}
      </section>

      {/* Kickstarter only: renders nothing for any other programme. */}
      <ShowcasePanel batchId={batchId} canModerate={canManage} />

      {/* Gradebook, students × assessments matrix */}
      <section className="panel">
        <h3>Gradebook</h3>
        {!gradebook || gradebook.rows.length === 0 ? (
          <Empty inline icon="students" title="No students to grade yet." hint="Enrol students in the roster above and the gradebook fills in." />
        ) : gradebook.columns.length === 0 ? (
          <Empty inline icon="grades" title="Nothing to grade yet." hint="Add an assignment or a project above and every student gets a column here." />
        ) : (
          <div className="table-wrap">
            <table className="grade-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  {gradebook.columns.map((c) => <th scope="col" key={c.id} title={c.title}>{c.title.length > 14 ? c.title.slice(0, 13) + '…' : c.title}</th>)}
                  <th scope="col">Avg</th>
                </tr>
              </thead>
              <tbody>
                {gradebook.rows.map((r) => (
                  <tr key={r.studentId}>
                    <th scope="row" className="gb-rowhead">{r.name}</th>
                    {r.cells.map((cv, i) => (
                      <td key={gradebook.columns[i].id} className={`gb-cell gb-${cv.status}`}>
                        {cv.score == null
                          ? (cv.status === 'submitted' ? '•' : '-')
                          : (gradebook.columns[i].max ? `${cv.score}/${gradebook.columns[i].max}` : cv.score)}
                      </td>
                    ))}
                    <td><strong>{r.avgPct != null ? `${r.avgPct}%` : '-'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// Admin roster row: clickable identity + clearly-labeled actions, instead of
// cryptic chip glyphs. Blocked members are visually muted with an explicit badge.
// One Drive per cohort: the curriculum is shared, its recordings are not. See
// server/utils/classLinks.js for the three states of `current`.
function ClassDrive({ current, onSave }) {
  const [url, setUrl] = useState(current || '');
  useEffect(() => setUrl(current || ''), [current]);
  const unchanged = url.trim() === (current || '');
  return (
    <section className="panel">
      <h3 className="h3-ic"><LineIcon name="video" size={17} /> Class recordings</h3>
      <p className="muted">
        {current == null
          ? 'Students here open the Drive link set on the lessons. Paste a link to give this batch its own.'
          : current
            ? 'Every class lesson opens this Drive for this batch.'
            : 'No Drive yet, so students here see "Video not available yet".'}
        {' '}Share it as Anyone with the link → Viewer, or students get a request-access screen.
      </p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (!unchanged) onSave(url.trim()); }}>
        <input className="ce-field" style={{ flex: 1, width: 'auto', minWidth: 0 }} type="url" placeholder="https://drive.google.com/drive/folders/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn sm" disabled={unchanged}>Save</button>
      </form>
    </section>
  );
}

function MemberRow({ user, kind, href, blocked, onToggleBlock, onRemove }) {
  const name = user.fullName || user.email;
  return (
    <div className={`member-row ${blocked ? 'is-blocked' : ''}`}>
      <span className={`member-av ${kind === 'mentor' ? 'member-av-m' : ''}`}>{name[0].toUpperCase()}</span>
      <div className="member-id">
        <Link className="member-name" to={href} title={`Open ${kind} profile`}>{name}</Link>
        <div className="member-tags">
          {user.blocked?.lms && <span className="badge badge-blocked">LMS blocked</span>}
          {blocked && <span className="badge badge-blocked">course blocked</span>}
        </div>
      </div>
      <div className="member-actions">
        {kind === 'student' && <ContactButtons phone={user.phone} message={checkInMessage(user.fullName)} />}
        <button type="button" className={`btn sm ${blocked ? 'ghost' : 'ghost-danger'}`} onClick={onToggleBlock}>
          {blocked ? 'Unblock course' : 'Block course'}
        </button>
        <button type="button" className="btn sm quiet" title="Remove from batch" onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}
