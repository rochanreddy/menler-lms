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

// LinkedIn's "Add licence or certification" form, filled in. The student
// lands on the form with the name, issuer, date, credential ID and the verify
// link already in place and only has to press Save, so the certificate shows
// on their profile with a "Show credential" button that opens our verify page.
//
// Without LinkedIn's numeric company id the issuer appears as plain text
// "Menler" with no logo. Set VITE_LINKEDIN_ORG_ID (the number in the company
// page's admin URL) and it links to the company page with the logo instead.
const LINKEDIN_ORG_ID = String(import.meta.env.VITE_LINKEDIN_ORG_ID || '').trim();

export function linkedInAddUrl(cert) {
  const issued = new Date(cert.issuedAt);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: programmeLabel(cert.program) || 'Menler Fellowship',
  });
  if (LINKEDIN_ORG_ID) params.set('organizationId', LINKEDIN_ORG_ID);
  else params.set('organizationName', 'Menler');
  if (!Number.isNaN(issued.getTime())) {
    params.set('issueYear', String(issued.getFullYear()));
    params.set('issueMonth', String(issued.getMonth() + 1));
  }
  if (cert.certId) params.set('certId', cert.certId);
  if (cert.verifyUrl) params.set('certUrl', cert.verifyUrl);
  return `https://www.linkedin.com/profile/add?${params}`;
}
