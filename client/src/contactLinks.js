// Phone numbers in the LMS are typed by hand ("98480 12345", "+91-98480…",
// "098480…"). wa.me and tel: want digits with the country code, so this turns
// what we have into that, or '' when there is too little to dial.
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 10 ? d : '';
}

// The opening line WhatsApp shows ready to send. First name only, as people
// write on WhatsApp.
export function checkInMessage(fullName) {
  const first = String(fullName || '').trim().split(/\s+/)[0];
  return `Hi${first ? ` ${first}` : ''}, this is the menler team. Just checking in on how the course is going. Anything we can help with?`;
}
