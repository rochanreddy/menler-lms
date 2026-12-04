import { useEffect, useState } from 'react';
import { api, uploadCurriculumPdf } from '../api.js';
import Empty, { Loading } from './Empty.jsx';
import FileViewer from './FileViewer.jsx';

// Admin: the brief and the solution of every assignment and project, one BATCH
// at a time. Each upload or removal is saved at once, on that batch's row only.
const SLOTS = [
  { slot: 'brief', field: 'briefUrl', label: 'Brief' },
  { slot: 'solution', field: 'solutionUrl', label: 'Solution' },
];
const startOf = (b) => new Date(b.startDate || b.createdAt || 0).getTime();

export default function BriefsManager({ program, batches, onClose }) {
  const list = [...batches].sort((a, b) => startOf(a) - startOf(b));
  const [batchId, setBatchId] = useState(String(list[list.length - 1]?.id || ''));
  const [type, setType] = useState('assignment');
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState(null);
  const batch = list.find((b) => String(b.id) === batchId);

  useEffect(() => {
    if (!batchId) { setRows([]); return undefined; }
    let live = true;
    setRows(null);
    setError('');
    api(`/assignments?batchId=${batchId}`)
      .then((d) => live && setRows(d.assignments || []))
      .catch((e) => live && (setError(e.message), setRows([])));
    return () => { live = false; };
  }, [batchId]);

  async function save(row, slot, file) {
    setBusy(`${row._id}:${slot}`);
    setError('');
    try {
      const url = file ? (await uploadCurriculumPdf(file)).url : '';
      const { assignment } = await api(`/assignments/${row._id}/files`, { method: 'PATCH', body: { slot, url } });
      setRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, briefUrl: assignment.briefUrl, solutionUrl: assignment.solutionUrl } : r)));
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  // A batch on the new set keeps a few old "Weekly Assignment: …" rows only
  // because students handed in against them. Nothing to upload there.
  const onNewSet = (rows || []).some((r) => /^Weekly Assignment \d+ ·/.test(r.title));
  const shown = (rows || [])
    .filter((r) => r.type === type && !(onNewSet && r.title.startsWith('Weekly Assignment:')))
    .sort((a, b) => (a.week ?? 99) - (b.week ?? 99) || a.title.localeCompare(b.title, undefined, { numeric: true }));

  return (
    <div>
      <button className="btn ghost sm" onClick={onClose}>← Programs</button>
      <div className="page-head">
        <div>
          <div className="eyebrow">{program.title}</div>
          <h1>Briefs &amp; solutions</h1>
          <p>Changes apply to <strong>{batch?.name || 'the selected batch'}</strong> only and save straight away. PDF, up to 15 MB.</p>
        </div>
      </div>

      <div className="panel row" style={{ flexWrap: 'wrap' }}>
        {list.map((b) => (
          <button key={b.id} className={`btn sm ${String(b.id) === batchId ? '' : 'quiet'}`} disabled={!!busy} onClick={() => setBatchId(String(b.id))}>{b.name}</button>
        ))}
        <span style={{ flex: 1 }} />
        {['assignment', 'project'].map((t) => (
          <button key={t} className={`btn sm ${t === type ? '' : 'quiet'}`} onClick={() => setType(t)}>{t === 'project' ? 'Projects' : 'Assignments'}</button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {rows === null ? <Loading /> : (
        <div className="list">
          {shown.map((r) => (
            <div className="panel" key={r._id}>
              <strong>{r.title}</strong>
              {r.groupLabel && <span className="muted"> · {r.groupLabel}</span>}
              {SLOTS.map(({ slot, field, label }) => {
                const url = r[field];
                const working = busy === `${r._id}:${slot}`;
                return (
                  <div className="list-row" key={slot}>
                    <div>{label} <span className="muted">· {url ? 'uploaded' : 'none'}</span></div>
                    <div className="row-actions">
                      {url && <button className="btn sm quiet" onClick={() => setViewer({ label, subtitle: r.title, url })}>View</button>}
                      <label className={`btn sm ${url ? 'quiet' : ''}`}>
                        {working ? 'Saving…' : url ? 'Replace' : 'Upload'}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          hidden
                          disabled={!!busy}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) save(r, slot, f); }}
                        />
                      </label>
                      {url && (
                        <button
                          className="btn sm quiet"
                          disabled={!!busy}
                          onClick={() => { if (window.confirm(`Remove the ${label.toLowerCase()} of "${r.title}" for ${batch?.name}?`)) save(r, slot, null); }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {shown.length === 0 && <Empty icon="programs" title={`No ${type}s on this batch.`} hint={list.length ? 'Pick another batch above.' : 'Add a cohort to this programme first.'} />}
        </div>
      )}
      {viewer && <FileViewer {...viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}
