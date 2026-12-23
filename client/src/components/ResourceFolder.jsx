import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchStoredFileBytes, isStoredFile } from '../api.js';
import { zipFiles } from '../zip.js';
import LessonIcon from './LessonIcon.jsx';
import LineIcon from './LineIcon.jsx';
import { openOutside, opensInReader, outsideHint } from './ReadingPicker.jsx';

// The Resources folder on an assignment or project: the data to work on, kept
// in the subfolders the brief refers to. One button saves the whole folder,
// because these files are for loading into Claude or n8n, not for reading here.
const safe = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

export default function ResourceFolder({ title, items, onOpen, onClose }) {
  const panelRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus(); };
  }, []);

  // A pasted link has no bytes of ours to put in the zip.
  const files = items.filter((it) => isStoredFile(it.url));
  const folders = [...new Set(items.map((it) => it.folder || ''))];

  async function download() {
    setBusy(true);
    setError('');
    try {
      const root = safe(title);
      const zipped = await Promise.all(files.map(async (it) => ({
        path: [root, ...(it.folder ? it.folder.split('/') : []), it.name].map(safe).join('/'),
        bytes: await fetchStoredFileBytes(it.url),
      })));
      const url = URL.createObjectURL(zipFiles(zipped));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${root}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  return createPortal(
    <div className="rp-overlay" onClick={onClose}>
      <div className="rp" ref={panelRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Resources for ${title}`}>
        <div className="rp-head">
          <div>
            <div className="fv-kicker">Resources</div>
            <div className="rp-title">{title}</div>
          </div>
          <button className="fv-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="rp-scroll">
          {folders.map((folder) => (
            <ul className="rp-list" key={folder} aria-label={folder || 'Files'}>
              {folder && <li className="rp-folder"><LineIcon name="folder" size={15} /> {folder}</li>}
              {items.filter((it) => (it.folder || '') === folder).map((it) => {
                const reader = opensInReader(it.url, it.name);
                return (
                  <li key={`${it.url}-${it.name}`}>
                    <button type="button" className="rp-item" onClick={() => (reader ? onOpen(it) : openOutside(it))}>
                      <span className="rp-icon"><LessonIcon type={reader ? 'pdf' : 'text'} size={16} /></span>
                      <span className="rp-copy">
                        <span className="rp-name">{it.name}</span>
                        <span className="rp-from">{reader ? 'opens here' : outsideHint(it)}</span>
                      </span>
                      <span className="rp-go"><LineIcon name="chevron" size={14} /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
        {files.length > 0 && (
          <div className="rp-foot">
            {error && <p className="error">{error}</p>}
            <button type="button" className={`btn ${busy ? 'is-busy' : ''}`} disabled={busy} onClick={download}>
              <LineIcon name="download" size={15} /> {busy ? 'Preparing…' : `Download folder (${files.length} ${files.length === 1 ? 'file' : 'files'})`}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
