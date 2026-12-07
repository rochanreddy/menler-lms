// Who is this Zoom participant? The rules, without a database.
//
// The webhook used to match on email alone, and Zoom only sends an email for a
// participant signed in to a Zoom account. Students join as "Ankita's
// Macbook", "Rakesh’s iPhone" or a first name typed into the web client, so
// for C2 (Nov 2026) not one join became attendance: every present on record
// came from the LMS Join button, and a student who opened the link from
// WhatsApp was marked absent. These rules are the fallback, tried in order,
// and every one of them refuses rather than guesses when two students fit.

/** "Rakesh’s iPhone " → "rakesh s iphone". Accents and punctuation folded. */
export function nameKey(s) {
  return String(s || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Device and pronoun noise a person's own name is buried in. Stripped only for
// the name rules, never for the remembered-name rule, which matches exactly.
const NOISE = /\b(s|iphone|ipad|android|macbook|mac|air|pro|laptop|phone|pc|desktop|galaxy|pixel|\d+|he|him|she|her|they|them)\b/g;
const bare = (key) => key.replace(NOISE, ' ').replace(/\s+/g, ' ').trim();

/**
 * Match a Zoom display name to one student among `candidates` — the students
 * of the batches with a class on that meeting right now.
 *
 * candidates: [{ _id, fullName, email, zoomNames }]
 * Returns { id, rule } or null.
 */
export function matchParticipant(displayName, candidates) {
  const key = nameKey(displayName);
  if (!key || !candidates?.length) return null;
  const only = (list, rule) => (list.length === 1 ? { id: String(list[0]._id), rule } : null);

  // 1. A name an admin has already mapped to this student.
  const remembered = candidates.filter((c) => (c.zoomNames || []).includes(key));
  if (remembered.length) return only(remembered, 'remembered');

  const b = bare(key);
  if (!b) return null;

  // 2. Their full name, as the LMS has it.
  const full = candidates.filter((c) => bare(nameKey(c.fullName)) === b);
  if (full.length) return only(full, 'full name');

  // 3. The local part of their email ("rakeshpandey108" → "rakeshpandey").
  const local = candidates.filter((c) => {
    const l = nameKey(String(c.email || '').split('@')[0]).replace(/\d+/g, '').replace(/\s+/g, '');
    return l.length >= 4 && l === b.replace(/\s+/g, '');
  });
  if (local.length) return only(local, 'email name');

  // 4. A first name (+ optional surname) agreeing with exactly one student:
  //    "Vidhya" → "Vidhya Karthik", "Rakesh s iPhone" → "Rakesh Pandey".
  const words = b.split(' ');
  const first = words[0];
  if (first.length < 3) return null;
  //    An account named in one word ("rakeshpandey") or not at all is read by
  //    its start, or its email's: "Rakesh" → rakeshpandey108@gmail.com.
  const byFirst = candidates.filter((c) => {
    const parts = bare(nameKey(c.fullName)).split(' ');
    if (parts[0] === first) {
      return words.length === 1 || parts.length === 1 || parts.slice(1).includes(words[words.length - 1]);
    }
    if (first.length < 4) return false;
    const local = nameKey(String(c.email || '').split('@')[0]).replace(/[\s\d]+/g, '');
    return (parts.length === 1 && parts[0].startsWith(first)) || local.startsWith(first);
  });
  return only(byFirst, 'first name');
}
