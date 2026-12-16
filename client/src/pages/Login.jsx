import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setToken } from '../api.js';
import MenlerWordmark from '../components/MenlerWordmark.jsx';
import ForgotPassword from '../components/ForgotPassword.jsx';
import { Alert, Button, Input, Stack, Text } from '../components/ui/index.js';

// The demo accounts, as data — the box below fills the form from these instead
// of asking whoever's driving to retype a password from the screen.
//
// These are the `seed:full` fixture on the `menler_test` database (see
// docs/TEST-ACCOUNTS.md), NOT live accounts: run the local server against
// menler_test to use them. That is also what keeps local testing out of the
// real cohort — chat rooms are named after the batch id, so a test message
// sent with the live database behind it lands in a room real students read.
// Students are picked to cover chat: three in Kickstarter, one in Generalist,
// one in both, so two browsers can talk in the same room.
// The admin's password is whatever LMS_SEED_PASSWORD is in your server/.env, so
// picking it fills the email only. It is never written down in the repo.
const DEMOS = [
  { role: 'Admin', name: 'Menler Admin', email: 'admin@menler.in', password: '' },
  { role: 'Mentor', name: 'Imran Qureshi', email: 'imran.qureshi@menler.in', password: 'Test@1234' },
  { role: 'Student', name: 'Aarav Sharma', note: 'Kickstarter', email: 'aarav.sharma@student.menler.in', password: 'Test@1234' },
  { role: 'Student', name: 'Ananya Iyer', note: 'Kickstarter', email: 'ananya.iyer@student.menler.in', password: 'Test@1234' },
  { role: 'Student', name: 'Arjun Mehta', note: 'Kickstarter', email: 'arjun.mehta@student.menler.in', password: 'Test@1234' },
  { role: 'Student', name: 'Kabir Singh', note: 'Generalist', email: 'kabir.singh@student.menler.in', password: 'Test@1234' },
  { role: 'Student', name: 'Kavya Menon', note: 'Both batches', email: 'kavya.menon@student.menler.in', password: 'Test@1234' },
];

// Local dev only. `import.meta.env.DEV` is false in every `vite build`, so the
// list and these passwords are compiled out of anything that gets deployed.
// There is deliberately no flag to turn it on in a build.
const SHOW_DEMOS = import.meta.env.DEV;

/** "2 minutes ago" — how recently the other device was actually used. */
function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  return `${hours} hour${hours === 1 ? '' : 's'} ago`;
}

const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" /><circle cx="12" cy="12" r="2.6" />
  </svg>
);

const EyeOffIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 3l18 18" /><path d="M10.6 10.7a2 2 0 0 0 2.8 2.8" />
    <path d="M9.4 5.2A9.5 9.5 0 0 1 12 5c5 0 9 4.5 9 7a12 12 0 0 1-2.3 3.2" />
    <path d="M6.2 6.7C4 8.2 3 10.5 3 12c0 2.5 4 7 9 7a9.7 9.7 0 0 0 3.6-.7" />
  </svg>
);

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Set when the account is already signed in somewhere: { device, at }. The
  // sign-in is not refused outright — it is held until the user says whether
  // to sign that other device out, because sometimes the honest answer is
  // "that's my flatmate on my account" and sometimes it's "that's my old phone".
  const [takeover, setTakeover] = useState(null);
  // Swapped in over the sign-in form rather than routed to its own page: a
  // password reset is a detour from signing in, and it ends by coming back
  // here with the email already filled in.
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState('');
  const nav = useNavigate();

  async function signIn(force) {
    setErr('');
    setBusy(true);
    try {
      const { accessToken, refreshToken, user } = await api('/auth/login', { method: 'POST', body: { email, password, force } });
      setToken(accessToken, refreshToken);
      setTakeover(null);
      onLogin(user);
      nav('/app');
    } catch (e2) {
      if (e2.code === 'session_active') setTakeover({ device: e2.data?.device || 'another device', at: e2.data?.last_seen_at });
      else setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e) => { e.preventDefault(); signIn(false); };

  return (
    <div className="auth">
      {/* The hero is pattern-layer, styled on the dark stage. It stays as-is:
          the token layer has no dark-surface text roles yet, so routing it
          through Text would render ink-on-indigo. */}
      <div className="auth-hero">
        <div className="auth-brand"><MenlerWordmark size={30} theme="dark" tagline /></div>
        <div className="auth-hero-copy">
          <h2><span>Learning that ships.</span><span>Credential that counts.</span><span>Outcomes that compound.</span></h2>
          <p>Build your AI native portfolio.</p>
        </div>
        <div />
      </div>

      {forgot ? (
        <ForgotPassword
          initialEmail={email}
          onCancel={() => setForgot(false)}
          onDone={(who) => {
            setForgot(false);
            setEmail(who);
            setPassword('');
            setErr('');
            setNotice('Password changed. Sign in with your new password.');
          }}
        />
      ) : (
      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <Stack gap="6">
            <Text role="heading-1">Welcome to Menler</Text>

            {notice && <Alert tone="success">{notice}</Alert>}

            <Stack gap="4">
              <Input
                label="Email"
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                id="login-password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                // Mistyping a password you can't see is the single most common
                // reason a sign-in fails twice in a row.
                trailingAction={(
                  <button
                    type="button"
                    className="ui-input-action"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    title={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                )}
              />
            </Stack>

            {err && <Alert tone="error">{err}</Alert>}

            {/* One device at a time. Say where the account is in use, then let
                them take it over — the alternative, silently kicking whoever is
                mid-lesson on the other device, is the same action with the
                explanation removed. */}
            {takeover && (
              <Alert tone="warning">
                <Stack gap="3">
                  <span>
                    This account is currently being used on <strong>{takeover.device}</strong>
                    {takeover.at ? ` (active ${timeAgo(takeover.at)})` : ''}. Only one device can
                    be signed in at a time.
                  </span>
                  <div className="row" style={{ gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <Button type="button" size="sm" loading={busy} onClick={() => signIn(true)}>
                      Sign in here and sign that device out
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setTakeover(null)}>
                      Cancel
                    </Button>
                  </div>
                </Stack>
              </Alert>
            )}

            <Button type="submit" size="lg" loading={busy}>Sign in</Button>

            <div className="auth-alt">
              <Button type="button" variant="link" size="sm" onClick={() => { setForgot(true); setErr(''); setNotice(''); }}>
                Forgot your password?
              </Button>
            </div>

            {SHOW_DEMOS && (
              <div className="demo-box">
                <div className="eyebrow">Test accounts (local only), select one to fill the form</div>
                {DEMOS.map((d) => (
                  <button
                    type="button"
                    key={d.email}
                    className="demo-row demo-row-btn"
                    onClick={() => { setEmail(d.email); setPassword(d.password); setErr(''); }}
                  >
                    <span className="demo-who"><b>{d.name}</b><small>{d.role}{d.note ? ` · ${d.note}` : ''}</small></span>
                    <code>{d.email}</code>
                  </button>
                ))}
              </div>
            )}
          </Stack>
        </form>
      </div>
      )}
    </div>
  );
}
