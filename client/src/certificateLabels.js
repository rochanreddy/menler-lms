// How a certificate names its programme and batch to a reader.
//
// The LMS stores the short internal titles: the programme "AI Generalist",
// the batch "AI Generalist - Sept 2026". A certificate and its verify page are
// read by strangers, so they get the full name of the fellowship and the
// batch as a plain month and year. Display only: what is stored on the
// certificate is left exactly as it was issued.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** "AI Generalist" → "AI Generalist Fellowship"; a title that already says
 *  Fellowship is left alone. */
export function programmeLabel(title) {
  const t = String(title || '').trim();
  if (!t || /fellowship/i.test(t)) return t;
  return `${/^ai\b/i.test(t) ? t : `AI ${t}`} Fellowship`;
}

/** "AI Generalist - Sept 2026" → "September 2026". A name with no month and
 *  year in it is shown as it is. */
export function batchLabel(name) {
  const n = String(name || '').trim();
  const m = n.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*'?(\d{4}|\d{2})\b/i);
  if (!m) return n;
  const month = MONTHS.findIndex((x) => x.toLowerCase().startsWith(m[1].toLowerCase()));
  const year = m[2].length === 2 ? `20${m[2]}` : m[2];
  return `${MONTHS[month]} ${year}`;
}
