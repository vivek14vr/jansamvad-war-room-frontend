import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileImage, Home, Link2, LockKeyhole, MapPin, Menu, Plus, Search, ShieldCheck, X } from 'lucide-react';
import './styles.css';
import './survey.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

let refreshPromise = null;

function notifyAuthExpired(path) {
  if (path.startsWith('/api/admin') || window.location.pathname === '/dashboard') window.dispatchEvent(new Event('auth-expired'));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const abortFromCaller = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', abortFromCaller, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }
}

async function apiFetch(path, options = {}) {
  const request = { ...options, credentials: 'include' };
  let response = await fetchWithTimeout(`${API_URL}${path}`, request);
  if (response.status !== 401 || path === '/api/auth/refresh' || path === '/api/auth/login') return response;

  if (!refreshPromise) {
    refreshPromise = fetchWithTimeout(`${API_URL}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
      .finally(() => { refreshPromise = null; });
  }
  const refreshResponse = await refreshPromise;
  if (!refreshResponse.ok) {
    notifyAuthExpired(path);
    return response;
  }
  const retriedResponse = await fetchWithTimeout(`${API_URL}${path}`, request);
  if (retriedResponse.status === 401) notifyAuthExpired(path);
  return retriedResponse;
}

const issueData = [
  { name: 'Drinking water', count: '3,892', color: 'coral', icon: '◉' },
  { name: 'Roads', count: '2,714', color: 'aqua', icon: '↗' },
  { name: 'Electricity', count: '2,131', color: 'lime', icon: '↯' },
  { name: 'Sanitation', count: '1,869', color: 'paper', icon: '⌁' },
];

const defaultSurveyFields = [
  { key: 'issue_type', label: 'What would you like to report?', type: 'single_choice', required: true, order: 1, options: ['Drinking water', 'Roads', 'Electricity', 'Sanitation', 'Healthcare', 'Other'] },
  { key: 'description', label: 'Tell us what happened or what needs attention', type: 'long_text', required: true, order: 2, options: [] },
  { key: 'location', label: 'Where is this happening?', type: 'short_text', required: true, order: 3, options: [] },
];

const legacySurveyCopy = {
  title: 'Community feedback form',
  description: 'Share a local issue or service concern so it can be reviewed and addressed.',
  location: 'Your area',
  labels: {
    service_issue: 'What would you like to report?',
    issue_type: 'What would you like to report?',
    description: 'Tell us what happened or what needs attention',
    location: 'Where is this happening?',
  },
};

function humanizeSurvey(survey) {
  if (survey?.slug !== 'codex-smoke-survey') return survey;
  return {
    ...survey,
    title: legacySurveyCopy.title,
    description: legacySurveyCopy.description,
    location: legacySurveyCopy.location,
    fields: (survey.fields || []).map((field) => ({
      ...field,
      label: legacySurveyCopy.labels[field.key] || field.label,
    })),
  };
}

function getPublicSurveySlug() {
  const querySlug = new URLSearchParams(window.location.search).get('survey');
  const pathMatch = window.location.pathname.match(/^\/survey\/([^/]+)\/?$/);
  const hashMatch = window.location.hash.match(/^#\/survey\/([^/?]+)/);
  return querySlug || pathMatch?.[1] || hashMatch?.[1] || '';
}

function publicSurveyUrl(slug) {
  return `${window.location.origin}/?survey=${encodeURIComponent(slug)}`;
}

function App() {
  const publicSurveySlug = getPublicSurveySlug();
  const initialScreen = window.location.pathname === '/dashboard' ? 'dashboard' : window.location.pathname === '/admin/login' ? 'admin-login' : 'home';
  const [screen, setScreen] = useState(initialScreen);
  const [user, setUser] = useState(null);
  const [authMessage, setAuthMessage] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', issue: 'Drinking water', description: '', location: 'Community area' });

  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setAuthChecked(true);
      setAuthMessage('Your session expired. Please sign in again.');
      if (window.location.pathname === '/dashboard') {
        window.history.replaceState({}, '', '/admin/login');
        setScreen('admin-login');
      }
    };
    window.addEventListener('auth-expired', handleAuthExpired);
    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, []);

  useEffect(() => {
    const handleRouteChange = () => setScreen(window.location.pathname === '/dashboard' ? 'dashboard' : window.location.pathname === '/admin/login' ? 'admin-login' : 'home');
    window.addEventListener('popstate', handleRouteChange);
    apiFetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          if (window.location.pathname === '/admin/login') {
            window.history.replaceState({}, '', '/dashboard');
            setScreen('dashboard');
          }
        } else if (window.location.pathname === '/dashboard') {
          window.history.replaceState({}, '', '/admin/login');
          setScreen('admin-login');
        }
      })
      .catch(() => {
        if (window.location.pathname === '/dashboard') {
          window.history.replaceState({}, '', '/admin/login');
          setScreen('admin-login');
        }
      })
      .finally(() => setAuthChecked(true));
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  const openDashboard = () => {
    const nextPath = user ? '/dashboard' : '/admin/login';
    window.history.pushState({}, '', nextPath);
    setScreen(user ? 'dashboard' : 'admin-login');
    setMobileNav(false);
  };
  const openHome = () => { window.history.pushState({}, '', '/'); setScreen('home'); };

  if (publicSurveySlug) return <PublicSurvey slug={decodeURIComponent(publicSurveySlug)} />;

  async function handleAuth(event) {
    event.preventDefault();
    setAuthMessage('');
    setAuthBusy(true);
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Unable to authenticate');
      if (data.user?.role !== 'admin') {
        await fetchWithTimeout(`${API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
        throw new Error('Admin access is required.');
      }
      setUser(data.user);
      window.history.pushState({}, '', '/dashboard');
      setScreen('dashboard');
    } catch (error) {
      setAuthMessage(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    window.history.replaceState({}, '', '/admin/login');
    setScreen('admin-login');
  }

  if (screen === 'dashboard' && !authChecked) return <div className="dashboard-loading">Checking secure session…</div>;

  if (screen === 'admin-login' || (screen === 'dashboard' && !user)) return <AdminLoginPage form={form} setForm={setForm} onSubmit={handleAuth} message={authMessage} busy={authBusy} />;

  if (screen === 'dashboard') {
    return <Dashboard user={user} onBack={openHome} onLogout={handleLogout} />;
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <button className="brand" onClick={openHome} aria-label="Community Voice home"><span>Community Voice</span><i /> <em>Workspace</em></button>
        <nav className={mobileNav ? 'site-nav is-open' : 'site-nav'}>
          <a href="#product" onClick={() => setMobileNav(false)}>Product</a>
          <a href="#workflow" onClick={() => setMobileNav(false)}>Workflow</a>
          <a href="#security" onClick={() => setMobileNav(false)}>Security</a>
          <button className="header-cta" onClick={openDashboard}>Open the workspace <ArrowUpRight size={17} /></button>
        </nav>
        <button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMobileNav((value) => !value)}>{mobileNav ? <X /> : <Menu />}</button>
      </header>

      <main>
        <section className="hero" id="product">
          <div className="hero-copy">
            <p className="hero-kicker">Community Voice / Local intelligence</p>
            <h1>Turn public voice into a clear action plan.</h1>
            <p className="hero-lede">One link. Real reports. Better decisions.</p>
            <p className="hero-body">Give every resident a simple way to report what needs attention, then give your team the context to act with confidence.</p>
            <button className="primary-button" onClick={openDashboard}>Open the workspace <ArrowUpRight size={19} /></button>
          <div className="hero-proof"><ShieldCheck size={17} /> Validated responses with a clear review trail</div>
          </div>
          <DashboardPreview onOpen={openDashboard} />
        </section>

        <section className="workflow-band" id="workflow">
          <Step number="01" title="Collect" copy="One shareable link lets people answer a focused public survey." />
          <Step number="02" title="Review" copy="Required fields, search, status, and internal notes keep every response useful." />
          <Step number="03" title="Act" copy="Assign the response, export the queue, and move work forward." />
        </section>

        <section className="live-section">
          <div className="section-intro"><p className="section-label">The live view</p><h2>A workspace built for what people are actually saying.</h2><p>A focused operating picture for your community: responses, context, and the issues rising fastest.</p><button className="text-button" onClick={openDashboard}>Open the dashboard <ArrowUpRight size={17} /></button></div>
          <DashboardPreview compact onOpen={openDashboard} />
        </section>

        <section className="security-section" id="security">
          <div><LockKeyhole size={21} /><h2>Trusted by design.</h2></div>
          <p>Private sessions, rotating refresh tokens, and a clear audit trail keep the workspace useful to the people responsible for it.</p>
          <button className="outline-button" onClick={openDashboard}>Open the workspace <ArrowUpRight size={17} /></button>
        </section>
      </main>

      <footer className="site-footer"><span>Community Voice <small>Workspace</small></span><span>Made for clearer local action.</span>{user && <button onClick={openDashboard}>Open workspace <ArrowUpRight size={15} /></button>}</footer>
    </div>
  );
}

function Step({ number, title, copy }) { return <div className="step"><span>{number}</span><div><h3>{title}</h3><p>{copy}</p></div></div>; }

function DashboardPreview({ compact = false, onOpen }) {
  return <div className={compact ? 'dashboard-preview compact' : 'dashboard-preview'}>
    <div className="preview-sidebar"><div className="preview-brand">C <span>Workspace</span></div><div className="preview-nav"><span className="active"><Home size={14} />Overview</span><span><FileImage size={14} />Forms</span><span><Link2 size={14} />Data</span><span><MapPin size={14} />Areas</span></div><div className="preview-nav lower"><span><Link2 size={14} />Share a form</span><span><Plus size={14} />Create form</span></div></div>
    <div className="preview-main"><div className="preview-top"><strong>Community overview</strong><span>Today · 10:24 <ChevronDown size={14} /></span></div><div className="preview-stats"><Metric value="12,606" label="responses" tone="aqua" /><Metric value="10,492" label="reviewed" tone="lime" /><Metric value="9" label="active topics" tone="coral" /></div><div className="preview-content"><MapGraphic /><div className="preview-issues"><h4>Top topics <span>↗</span></h4>{issueData.map((issue) => <div className={issue.name === 'Drinking water' ? 'preview-issue selected' : 'preview-issue'} key={issue.name}><span>{issue.name}</span><strong>{issue.count}</strong><ArrowUpRight size={13} /></div>)}</div></div><button className="preview-open" onClick={onOpen}>Open workspace <ArrowUpRight size={15} /></button></div>
  </div>;
}

function Metric({ value, label, tone }) { return <div className={`metric ${tone}`}><strong>{value}</strong><span>{label}</span></div>; }

function MapGraphic({ selected = true }) { return <div className="map-graphic"><div className="map-lines" /><div className="map-label">Community</div><span className="map-dot d1" /><span className="map-dot d2" /><span className="map-dot d3" /><span className="map-dot d4" />{selected && <div className="map-cluster"><b>142</b><small>responses here</small></div>}</div>; }

function AdminLoginPage({ form, setForm, onSubmit, message, busy }) {
  return <div className="admin-login-shell"><div className="admin-login-card"><div className="admin-login-mark"><LockKeyhole size={20} /></div><p className="section-label">Admin access</p><h1>Open the workspace.</h1><p className="admin-login-copy">Sign in with the seeded administrator account to manage forms and review collected responses.</p><form onSubmit={onSubmit}><label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="username" required /></label><label>Password<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete="current-password" required /></label>{message && <div className="form-error" role="alert">{message}</div>}<button className="primary-button full" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Signing in…' : 'Sign in'} {!busy && <ArrowUpRight size={17} />}</button></form></div></div>;
}

function Dashboard({ user, onBack, onLogout }) {
  return <div className="dashboard-shell">
    <header className="dashboard-header"><button className="brand dashboard-brand" onClick={onBack}><span>Community Voice</span><i /><em>Workspace</em></button><div className="dashboard-user"><span>{user ? `${user.name} · ${user.role}` : 'Preview mode'}</span>{user && <button onClick={onLogout}>Sign out</button>}</div></header>
    <main className="dashboard-main simple-dashboard-main">
      <div className="simple-dashboard-intro"><p className="section-label">Admin workspace</p><h1>Manage your forms.</h1><p>Create a focused public form, publish it, then open it from Data collection to review every response.</p></div>
      <SurveyWorkspace />
    </main>
  </div>;
}

function PublicSurvey({ slug }) {
  const [survey, setSurvey] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const submissionKey = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setSurvey(null);
    setAnswers({});
    setMessage('');
    submissionKey.current = null;
    fetchWithTimeout(`${API_URL}/api/public/surveys/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'This survey is unavailable.');
        setSurvey(humanizeSurvey(data.survey));
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setMessage(error instanceof TypeError ? 'The survey service is unavailable right now.' : error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);

  const setAnswer = (key, value) => setAnswers((current) => ({ ...current, [key]: value }));
  const toggleMulti = (key, option) => setAnswers((current) => ({ ...current, [key]: [...(current[key] || []).filter((entry) => entry !== option), ...(current[key] || []).includes(option) ? [] : [option]] }));

  async function submit(event) {
    event.preventDefault();
    const missingField = survey?.fields.find((field) => {
      const value = answers[field.key];
      return field.required && (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0));
    });
    if (missingField) {
      setMessage(`${missingField.label} is required.`);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      submissionKey.current ||= globalThis.crypto?.randomUUID?.() || `submission-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const response = await fetchWithTimeout(`${API_URL}/api/public/surveys/${encodeURIComponent(slug)}/submissions`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submissionKey.current }, body: JSON.stringify({ answers }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to submit your response.');
      setReferenceCode(data.submission.referenceCode);
    } catch (error) {
      setMessage(error instanceof TypeError ? 'The survey service is unavailable right now.' : error.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="public-survey-shell"><div className="survey-loading">Loading survey…</div></div>;
  if (!survey) return <div className="public-survey-shell"><div className="survey-error"><p className="section-label">Community form</p><h1>We could not open this form.</h1><p>{message}</p><a href="/">Return to the workspace <ArrowUpRight size={16} /></a></div></div>;
  if (referenceCode) return <div className="public-survey-shell"><div className="survey-success"><div className="modal-lock success"><Check size={23} /></div><p className="section-label">Response received</p><h1>Thank you for speaking up.</h1><p>Your response is now in the local action queue. Keep this reference for follow-up.</p><strong>{referenceCode}</strong><a href="/">Return to the workspace <ArrowUpRight size={16} /></a></div></div>;

  return <div className="public-survey-shell"><main className="public-survey-main"><div className="survey-intro"><p className="section-label">Community form</p><h1>{survey.title}</h1>{survey.description && <p>{survey.description}</p>}</div><form className="public-survey-form" onSubmit={submit}>{survey.fields.map((field) => <SurveyField key={field.key} field={field} value={answers[field.key]} setAnswer={setAnswer} toggleMulti={toggleMulti} />)}{message && <div className="form-error" role="alert">{message}</div>}<button className="primary-button survey-submit" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Sending response…' : 'Submit response'} {!busy && <ArrowUpRight size={17} />}</button><p className="survey-privacy">Please do not share passwords, financial details, or emergency information in this form.</p></form></main></div>;
}

function SurveyField({ field, value, setAnswer, toggleMulti }) {
  if (field.type === 'single_choice') return <fieldset className="survey-field"><legend>{field.label}{field.required && <span> *</span>}</legend><div className="choice-grid">{field.options.map((option) => <label className={value === option ? 'choice-card selected' : 'choice-card'} key={option}><input type="radio" name={field.key} checked={value === option} onChange={() => setAnswer(field.key, option)} required={field.required && !value} /><span>{option}</span></label>)}</div></fieldset>;
  if (field.type === 'multi_choice') return <fieldset className="survey-field"><legend>{field.label}{field.required && <span> *</span>}</legend><div className="choice-grid">{field.options.map((option) => <label className={value?.includes(option) ? 'choice-card selected' : 'choice-card'} key={option}><input type="checkbox" checked={value?.includes(option) || false} onChange={() => toggleMulti(field.key, option)} /><span>{option}</span></label>)}</div></fieldset>;
  return <label className="survey-field">{field.label}{field.required && <span> *</span>}{field.type === 'long_text' ? <textarea value={value || ''} onChange={(event) => setAnswer(field.key, event.target.value)} required={field.required} placeholder="Write a clear description…" /> : <input value={value || ''} onChange={(event) => setAnswer(field.key, event.target.value)} required={field.required} />}</label>;
}

function cloneDefaultSurveyFields() {
  return defaultSurveyFields.map((field) => ({ ...field, options: [...field.options] }));
}

function prepareSurveyFields(fields) {
  const usedKeys = new Set();
  return fields.map((field, index) => {
    const fallback = `question_${index + 1}`;
    const baseKey = (field.key || field.label || fallback).toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || fallback;
    let key = baseKey;
    let suffix = 2;
    while (usedKeys.has(key)) key = `${baseKey}_${suffix++}`;
    usedKeys.add(key);
    return {
      ...field,
      key,
      order: index + 1,
      options: ['single_choice', 'multi_choice'].includes(field.type) ? (field.options || []).map((option) => option.trim()).filter(Boolean) : [],
    };
  });
}

function SurveyWorkspace() {
  const [activeSection, setActiveSection] = useState('create');
  const [surveys, setSurveys] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedSurveyId, setSelectedSurveyId] = useState('');
  const [submissionMeta, setSubmissionMeta] = useState({ total: 0, page: 1, pages: 1, nextCursor: null });
  const [filters, setFilters] = useState({ q: '', status: '', assignedTo: '', page: 1 });
  const [submissionCursor, setSubmissionCursor] = useState('');
  const [cursorHistory, setCursorHistory] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [notice, setNotice] = useState('');
  const [editingSurveyId, setEditingSurveyId] = useState('');
  const [createForm, setCreateForm] = useState({ title: '', description: '', location: 'Community area' });
  const [createFields, setCreateFields] = useState(cloneDefaultSurveyFields);
  const activeSurveys = surveys.filter((item) => item.status === 'active');
  const selectedSurvey = activeSurveys.find((item) => item.id === selectedSurveyId) || activeSurveys[0];

  async function loadSurveys(signal) {
    const response = await apiFetch('/api/admin/surveys', { signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to load forms.');
    }
    const data = await response.json();
    const nextSurveys = (data.surveys || []).map(humanizeSurvey);
    setSurveys(nextSurveys);
    setSelectedSurveyId((current) => nextSurveys.some((item) => item.id === current && item.status === 'active') ? current : nextSurveys.find((item) => item.status === 'active')?.id || '');
  }

  async function loadSubmissions(surveyId = selectedSurvey?.id, signal) {
    if (!surveyId || activeSection !== 'collection') return;
    const params = new URLSearchParams({ page: String(filters.page), limit: '10' });
    if (submissionCursor) params.set('cursor', submissionCursor);
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.status) params.set('status', filters.status);
    if (filters.assignedTo) params.set('assignedTo', filters.assignedTo);
    const response = await apiFetch(`/api/admin/surveys/${surveyId}/submissions?${params}`, { signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to load form responses.');
    }
    const data = await response.json();
    setSubmissions(data.submissions || []);
    setSubmissionMeta({ total: data.total ?? 0, page: data.page ?? filters.page, pages: data.pages ?? 1, nextCursor: data.nextCursor || null });
  }

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      loadSurveys(controller.signal),
      apiFetch('/api/admin/members', { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error('Unable to load workspace members.');
        setMembers((await response.json()).members || []);
      }),
    ]).catch((error) => {
      if (error.name !== 'AbortError') setNotice(error.message || 'Unable to load workspace data.');
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setFilters((current) => current.q === searchText ? current : ({ ...current, q: searchText, page: 1 })), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const filterSignature = `${selectedSurvey?.id || ''}|${filters.q}|${filters.status}|${filters.assignedTo}|${activeSection}`;
  const previousFilterSignature = useRef(filterSignature);
  useEffect(() => {
    if (previousFilterSignature.current !== filterSignature) {
      previousFilterSignature.current = filterSignature;
      setSubmissionCursor('');
      setCursorHistory([]);
      setFilters((current) => current.page === 1 ? current : ({ ...current, page: 1 }));
    }
  }, [filterSignature]);

  useEffect(() => {
    const controller = new AbortController();
    loadSubmissions(selectedSurvey?.id, controller.signal).catch((error) => {
      if (error.name !== 'AbortError') setNotice(error.message || 'Unable to load form responses.');
    });
    return () => controller.abort();
  }, [selectedSurvey?.id, filters.q, filters.status, filters.assignedTo, filters.page, submissionCursor, activeSection]);

  async function copyLink() {
    if (!selectedSurvey) return;
    const link = publicSurveyUrl(selectedSurvey.slug);
    try {
      await navigator.clipboard.writeText(link);
      setNotice('Share link copied.');
    } catch {
      const fallback = document.createElement('textarea');
      fallback.value = link;
      fallback.setAttribute('readonly', '');
      fallback.style.position = 'fixed';
      fallback.style.opacity = '0';
      document.body.appendChild(fallback);
      fallback.select();
      const copied = document.execCommand('copy');
      fallback.remove();
      setNotice(copied ? 'Share link copied.' : link);
    }
  }

  async function updateSubmission(id, changes) {
    try {
      const response = await apiFetch(`/api/admin/submissions/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Unable to update response.');
      }
      setNotice('Response updated.');
      await loadSubmissions();
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error.message || 'Unable to update response.');
    }
  }

  async function saveSurvey(event, publish = true) {
    event.preventDefault();
    const isEditing = Boolean(editingSurveyId);
    const payload = { ...createForm, fields: prepareSurveyFields(createFields), ...(isEditing ? {} : { status: publish ? 'active' : 'draft' }) };
    try {
      const response = await apiFetch(isEditing ? `/api/admin/surveys/${editingSurveyId}` : '/api/admin/surveys', { method: isEditing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNotice(data.message || 'Unable to save form.');
        return;
      }
      const savedId = data.survey?.id || editingSurveyId;
      setEditingSurveyId('');
      setCreateForm({ title: '', description: '', location: 'Community area' });
      setCreateFields(cloneDefaultSurveyFields());
      setNotice(isEditing ? 'Form changes saved.' : 'Form published and added to Data collection.');
      await loadSurveys();
      setActiveSection('collection');
      setSelectedSurveyId(savedId || '');
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message || 'Unable to save form.');
    }
  }

  async function downloadCsv() {
    if (!selectedSurvey) return;
    try {
      const response = await apiFetch(`/api/admin/surveys/${selectedSurvey.id}/submissions/export.csv`);
      if (!response.ok) return setNotice('Unable to export responses.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedSurvey.slug}-responses.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice('CSV export downloaded.');
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message || 'Unable to export responses.');
    }
  }

  const openNewSurvey = () => { setEditingSurveyId(''); setCreateForm({ title: '', description: '', location: 'Community area' }); setCreateFields(cloneDefaultSurveyFields()); setActiveSection('create'); setNotice(''); };
  const openEditSurvey = () => { if (!selectedSurvey) return; setEditingSurveyId(selectedSurvey.id); setCreateForm({ title: selectedSurvey.title, description: selectedSurvey.description || '', location: selectedSurvey.location || '' }); setCreateFields(selectedSurvey.fields.map((field, index) => ({ ...field, order: index + 1, options: [...(field.options || [])] }))); setActiveSection('create'); setNotice(''); };
  const switchSection = (section) => { setActiveSection(section); if (section === 'collection') setNotice(''); };

  return <section className="survey-workspace">
    <div className="workspace-tabs" role="tablist" aria-label="Admin sections">
      <button className={activeSection === 'create' ? 'workspace-tab active' : 'workspace-tab'} onClick={() => switchSection('create')} role="tab" aria-selected={activeSection === 'create'}><Plus size={16} /> Create form</button>
      <button className={activeSection === 'collection' ? 'workspace-tab active' : 'workspace-tab'} onClick={() => switchSection('collection')} role="tab" aria-selected={activeSection === 'collection'}><FileImage size={16} /> Data collection <span>{activeSurveys.length}</span></button>
    </div>
    {notice && <p className="survey-notice" role="status">{notice}</p>}
    {activeSection === 'create' ? <CreateSurveyForm form={createForm} setForm={setCreateForm} fields={createFields} setFields={setCreateFields} onSubmit={saveSurvey} submitLabel={editingSurveyId ? 'Save changes' : 'Publish form'} editing={Boolean(editingSurveyId)} /> : <>
      {!activeSurveys.length ? <div className="collection-empty"><FileImage size={22} /><h2>No published forms yet.</h2><p>Create a form and publish it. Published forms will appear here with their responses.</p><button className="primary-button small" onClick={openNewSurvey}><Plus size={15} /> Create form</button></div> : <>
        <div className="collection-intro"><div><p className="section-label">Published forms</p><h2>Choose a form to view its data.</h2></div><button className="ghost-button" onClick={openNewSurvey}><Plus size={15} /> Create form</button></div>
        <div className="active-form-grid">{activeSurveys.map((item) => <button key={item.id} className={selectedSurvey?.id === item.id ? 'active-form-card selected' : 'active-form-card'} onClick={() => { setSelectedSurveyId(item.id); setFilters((current) => ({ ...current, page: 1 })); }}><span className="active-form-status">Published</span><strong>{item.title}</strong><span>{item.responseCount || 0} responses · {item.location}</span><ArrowUpRight size={16} /></button>)}</div>
        {selectedSurvey && <div className="collection-detail"><div className="collection-detail-heading"><div><p className="section-label">{selectedSurvey.location}</p><h2>{selectedSurvey.title}</h2><span>{selectedSurvey.responseCount || 0} total responses</span></div><div className="collection-detail-actions"><button className="ghost-button" onClick={openEditSurvey}>Edit form</button><a className="outline-button dark" href={publicSurveyUrl(selectedSurvey.slug)} target="_blank" rel="noreferrer">Open form <ArrowUpRight size={15} /></a></div></div>
          <div className="collection-share"><div><span>Public form link</span><code>{publicSurveyUrl(selectedSurvey.slug)}</code></div><button className="primary-button small" onClick={copyLink}><Link2 size={15} /> {notice === 'Share link copied.' ? 'Copied' : 'Copy link'}</button></div>
          <div className="submission-toolbar"><label className="submission-search"><Search size={15} /><input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search responses" /></label><select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} aria-label="Filter by response status"><option value="">All statuses</option><option value="new">New</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select><select value={filters.assignedTo} onChange={(event) => setFilters((current) => ({ ...current, assignedTo: event.target.value, page: 1 }))} aria-label="Filter by assignee"><option value="">All assignees</option><option value="unassigned">Unassigned</option>{members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select><button className="ghost-button" onClick={downloadCsv}><Download size={15} /> Export CSV</button></div>
          <div className="submission-heading"><div><p className="section-label">Responses</p><h3>{submissionMeta.total} collected</h3></div><span>Page {submissionMeta.page} of {submissionMeta.pages}</span></div>
          <div className="submission-list">
            {submissions.length ? submissions.map((submission) => (
              <div className="submission-row" key={submission._id}>
                <div><strong>{submission.referenceCode}</strong><span>{new Date(submission.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span><small>{submission.assignedTo?.name || 'Unassigned'}</small></div>
                <div className="submission-answer">
                  {Object.entries(submission.answers || {}).map(([key, answer]) => <span key={key}><b>{(submission.questionSnapshot?.find((question) => question.key === key)?.label || key.replaceAll('_', ' '))}</b> {Array.isArray(answer) ? answer.join(', ') : answer}</span>)}
                  <input className="submission-note" value={submission.internalNotes || ''} onChange={(event) => setSubmissions((current) => current.map((item) => item._id === submission._id ? { ...item, internalNotes: event.target.value } : item))} onBlur={(event) => updateSubmission(submission._id, { internalNotes: event.target.value })} placeholder="Add internal note" />
                </div>
                <div className="submission-controls"><select value={submission.status} onChange={(event) => updateSubmission(submission._id, { status: event.target.value })} aria-label={`Update ${submission.referenceCode} status`}><option value="new">New</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select><select value={submission.assignedTo?._id || ''} onChange={(event) => updateSubmission(submission._id, { assignedTo: event.target.value })} aria-label={`Assign ${submission.referenceCode}`}><option value="">Unassigned</option>{members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></div>
              </div>
            )) : <div className="workspace-empty">No responses match these filters.</div>}
          </div>
          <div className="submission-pagination"><button className="ghost-button" disabled={cursorHistory.length === 0} onClick={() => { const previousCursor = cursorHistory.at(-1) || ''; setCursorHistory((current) => current.slice(0, -1)); setSubmissionCursor(previousCursor); setFilters((current) => ({ ...current, page: Math.max(current.page - 1, 1) })); }}><ChevronLeft size={15} /> Previous</button><span>{submissionMeta.total ? `${(submissionMeta.page - 1) * 10 + 1}–${Math.min(submissionMeta.page * 10, submissionMeta.total)} of ${submissionMeta.total}` : '0 responses'}</span><button className="ghost-button" disabled={!submissionMeta.nextCursor} onClick={() => { setCursorHistory((current) => [...current, submissionCursor]); setSubmissionCursor(submissionMeta.nextCursor); setFilters((current) => ({ ...current, page: current.page + 1 })); }}>Next <ChevronRight size={15} /></button></div>
        </div>}
      </>}
    </>}
  </section>;
}

function CreateSurveyForm({ form, setForm, fields, setFields, onSubmit, submitLabel = 'Publish form', editing = false }) {
  const updateField = (index, changes) => setFields((current) => current.map((field, fieldIndex) => fieldIndex === index ? { ...field, ...changes } : field));
  const addField = () => setFields((current) => [...current, { key: '', label: '', type: 'short_text', required: false, order: current.length + 1, options: [] }]);
  const removeField = (index) => setFields((current) => current.filter((_field, fieldIndex) => fieldIndex !== index));
  return <form className="new-survey-form simple-form" onSubmit={onSubmit}><div className="form-intro"><p className="section-label">{editing ? 'Edit form' : 'Create form'}</p><strong>{editing ? 'Update the questions and details for this form.' : 'Create a simple form to collect community responses.'}</strong></div><label>Form title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Example: Community feedback form" required /></label><label>Area or group<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Example: Local community" required /></label><label>Short description<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What do you want people to tell you?" /></label><div className="question-editor-list"><div className="question-editor-heading"><div><strong>Questions</strong><span>Add only what you need.</span></div><button type="button" className="ghost-button" onClick={addField}><Plus size={14} /> Add question</button></div>{fields.map((field, index) => <div className="question-editor" key={`${field.key || 'question'}-${index}`}><div className="question-editor-top"><strong>Question {index + 1}</strong><button type="button" className="question-remove" onClick={() => removeField(index)} disabled={fields.length === 1}>Remove</button></div><input value={field.label} onChange={(event) => updateField(index, { label: event.target.value })} placeholder="Ask a clear question" required /><div className="question-editor-grid"><select value={field.type} onChange={(event) => updateField(index, { type: event.target.value, options: ['single_choice', 'multi_choice'].includes(event.target.value) ? field.options?.length ? field.options : ['', ''] : [] })} aria-label={`Type for question ${index + 1}`}><option value="short_text">Short answer</option><option value="long_text">Long answer</option><option value="single_choice">Choose one</option><option value="multi_choice">Choose multiple</option></select><label className="required-toggle"><input type="checkbox" checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} /> Required</label></div>{['single_choice', 'multi_choice'].includes(field.type) && <textarea value={(field.options || []).join('\n')} onChange={(event) => updateField(index, { options: event.target.value.split('\n') })} placeholder="Enter one option per line" required />}</div>)}</div><button className="primary-button small" type="submit">{submitLabel} <ArrowUpRight size={15} /></button></form>;
}

createRoot(document.getElementById('root')).render(<App />);
