import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileImage, Home, Link2, LockKeyhole, MapPin, Menu, Mic, Plus, Search, ShieldCheck, X } from 'lucide-react';
import './styles.css';
import './survey.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

let refreshPromise = null;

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
  if (!refreshResponse.ok) return response;
  return fetchWithTimeout(`${API_URL}${path}`, request);
}

const issueData = [
  { name: 'Drinking water', count: '3,892', color: 'coral', icon: '◉' },
  { name: 'Roads', count: '2,714', color: 'aqua', icon: '↗' },
  { name: 'Electricity', count: '2,131', color: 'lime', icon: '↯' },
  { name: 'Sanitation', count: '1,869', color: 'paper', icon: '⌁' },
];

const defaultSurveyFields = [
  { key: 'issue_type', label: 'What needs attention?', type: 'single_choice', required: true, order: 1, options: ['Drinking water', 'Roads', 'Electricity', 'Sanitation', 'Healthcare', 'Other'] },
  { key: 'description', label: 'Tell us what is happening', type: 'long_text', required: true, order: 2, options: [] },
  { key: 'location', label: 'Where is this happening?', type: 'short_text', required: true, order: 3, options: [] },
];

const demoReports = [
  { id: 'R-00033', issue: 'Drinking water', place: 'Sector 22, Chandigarh', age: '12 min ago', status: 'Verified', detail: 'A public tap is leaking beside the bus stop. Photo and location attached.' },
  { id: 'R-00032', issue: 'Roads', place: 'Dhanas Village', age: '28 min ago', status: 'In review', detail: 'Potholes have expanded after the last rain. Residents requested resurfacing.' },
  { id: 'R-00031', issue: 'Electricity', place: 'Manimajra', age: '44 min ago', status: 'Verified', detail: 'Street lights are out across the service lane after 7pm.' },
];

function normalizeReport(report) {
  return {
    id: report._id ? `R-${report._id.slice(-5).toUpperCase()}` : report.id,
    issue: report.issue,
    place: report.location,
    age: report.createdAt ? new Date(report.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Just now',
    status: report.status === 'verified' ? 'Verified' : report.status === 'in-progress' ? 'In progress' : 'In review',
    detail: report.description || report.detail || 'No additional description was provided.',
  };
}

function App() {
  const publicSurveyMatch = window.location.pathname.match(/^\/survey\/([^/]+)/);
  const [screen, setScreen] = useState(window.location.pathname === '/dashboard' ? 'dashboard' : 'home');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [user, setUser] = useState(null);
  const [authMessage, setAuthMessage] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState(issueData[0].name);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSaved, setReportSaved] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', issue: 'Drinking water', description: '', location: 'Chandigarh' });

  useEffect(() => {
    const handleRouteChange = () => setScreen(window.location.pathname === '/dashboard' ? 'dashboard' : 'home');
    window.addEventListener('popstate', handleRouteChange);
    apiFetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.user && setUser(data.user))
      .catch(() => {});
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  const activeIssue = useMemo(() => issueData.find((item) => item.name === selectedIssue) || issueData[0], [selectedIssue]);
  const openDashboard = () => { window.history.pushState({}, '', '/dashboard'); setScreen('dashboard'); setMobileNav(false); };
  const openHome = () => { window.history.pushState({}, '', '/'); setScreen('home'); };
  const openReport = () => { setReportSaved(false); setReportMessage(''); setReportOpen(true); };

  if (publicSurveyMatch) return <PublicSurvey slug={decodeURIComponent(publicSurveyMatch[1])} />;

  async function handleAuth(event) {
    event.preventDefault();
    setAuthMessage('');
    setAuthBusy(true);
    const endpoint = authMode === 'login' ? 'login' : 'register';
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/auth/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Unable to authenticate');
      setUser(data.user);
      setAuthOpen(false);
      openDashboard();
    } catch (error) {
      setAuthMessage(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    openHome();
  }

  async function handleReport(event) {
    event.preventDefault();
    setReportSaved(false);
    if (!user) {
      setAuthMode('login');
      setAuthOpen(true);
      return;
    }
    setReportBusy(true);
    setReportMessage('');
    try {
      const response = await apiFetch('/api/reports', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Unable to submit the report.');
      setReportSaved(true);
      setForm((current) => ({ ...current, description: '' }));
    } catch (error) {
      setReportMessage(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message);
    } finally {
      setReportBusy(false);
    }
  }

  if (screen === 'dashboard' && !user) {
    return <><DashboardAccessGate onBack={openHome} onSignIn={() => { setAuthMode('login'); setAuthOpen(true); }} />{authOpen && <AuthModal mode={authMode} setMode={setAuthMode} form={form} setForm={setForm} onSubmit={handleAuth} message={authMessage} busy={authBusy} onClose={() => setAuthOpen(false)} />}</>;
  }

  if (screen === 'dashboard') {
    return <Dashboard user={user} onBack={openHome} onLogout={handleLogout} selectedIssue={selectedIssue} setSelectedIssue={setSelectedIssue} activeIssue={activeIssue} reportOpen={reportOpen} onOpenReport={openReport} setReportOpen={setReportOpen} form={form} setForm={setForm} handleReport={handleReport} reportSaved={reportSaved} reportBusy={reportBusy} reportMessage={reportMessage} />;
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <button className="brand" onClick={openHome} aria-label="JanSamvad home"><span>JanSamvad</span><i /> <em>War Room</em></button>
        <nav className={mobileNav ? 'site-nav is-open' : 'site-nav'}>
          <a href="#product" onClick={() => setMobileNav(false)}>Product</a>
          <a href="#workflow" onClick={() => setMobileNav(false)}>Workflow</a>
          <a href="#security" onClick={() => setMobileNav(false)}>Security</a>
          <button className="header-cta" onClick={openDashboard}>See the live war room <ArrowUpRight size={17} /></button>
        </nav>
        <button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMobileNav((value) => !value)}>{mobileNav ? <X /> : <Menu />}</button>
      </header>

      <main>
        <section className="hero" id="product">
          <div className="hero-copy">
            <p className="hero-kicker">JanSamvad / Constituency intelligence</p>
            <h1>Turn public voice into a clear action plan.</h1>
            <p className="hero-lede">One link. Real reports. Better decisions.</p>
            <p className="hero-body">Give every resident a simple way to report what needs attention, then give your team the context to act with confidence.</p>
            <button className="primary-button" onClick={openDashboard}>See the live war room <ArrowUpRight size={19} /></button>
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
          <div className="section-intro"><p className="section-label">The live view</p><h2>A war room built for what people are actually saying.</h2><p>A focused operating picture for Chandigarh today: reports, proof, and the issues rising fastest.</p><button className="text-button" onClick={openDashboard}>Open the dashboard <ArrowUpRight size={17} /></button></div>
          <DashboardPreview compact onOpen={openDashboard} />
        </section>

        <section className="security-section" id="security">
          <div><LockKeyhole size={21} /><h2>Trusted by design.</h2></div>
          <p>Private sessions, rotating refresh tokens, and a clear audit trail keep the war room useful to the people responsible for it.</p>
          <button className="outline-button" onClick={() => { setAuthMode('register'); setAuthOpen(true); }}>Create a workspace <Plus size={17} /></button>
        </section>
      </main>

      <footer className="site-footer"><span>JanSamvad <small>War Room</small></span><span>Made for clearer local action.</span><button onClick={() => { setAuthMode('login'); setAuthOpen(true); }}>{user ? `Signed in as ${user.name}` : 'Sign in'} <ArrowUpRight size={15} /></button></footer>
      {authOpen && <AuthModal mode={authMode} setMode={setAuthMode} form={form} setForm={setForm} onSubmit={handleAuth} message={authMessage} busy={authBusy} onClose={() => setAuthOpen(false)} />}
    </div>
  );
}

function Step({ number, title, copy }) { return <div className="step"><span>{number}</span><div><h3>{title}</h3><p>{copy}</p></div></div>; }

function DashboardAccessGate({ onBack, onSignIn }) {
  return <div className="dashboard-shell"><header className="dashboard-header"><button className="brand dashboard-brand" onClick={onBack}><span>JanSamvad</span><i /><em>War Room</em></button></header><main className="dashboard-main"><div className="preview-survey-note"><LockKeyhole size={18} /><div><strong>Sign in to open the war room</strong><span>Your workspace data, response queue, and operational reports are available after authentication.</span></div><button className="primary-button small" onClick={onSignIn}>Sign in <ArrowUpRight size={15} /></button></div></main></div>;
}

function DashboardPreview({ compact = false, onOpen }) {
  return <div className={compact ? 'dashboard-preview compact' : 'dashboard-preview'}>
    <div className="preview-sidebar"><div className="preview-brand">J <span>War Room</span></div><div className="preview-nav"><span className="active"><Home size={14} />Overview</span><span><FileImage size={14} />Reports</span><span><Link2 size={14} />Issues</span><span><MapPin size={14} />Evidence</span></div><div className="preview-nav lower"><span><Link2 size={14} />Share a link</span><span><Plus size={14} />Add report</span></div></div>
    <div className="preview-main"><div className="preview-top"><strong>Chandigarh overview</strong><span>Today · 10:24 <ChevronDown size={14} /></span></div><div className="preview-stats"><Metric value="12,606" label="reports" tone="aqua" /><Metric value="10,492" label="verified" tone="lime" /><Metric value="9" label="active issues" tone="coral" /></div><div className="preview-content"><MapGraphic /><div className="preview-issues"><h4>Top issues <span>↗</span></h4>{issueData.map((issue) => <div className={issue.name === 'Drinking water' ? 'preview-issue selected' : 'preview-issue'} key={issue.name}><span>{issue.name}</span><strong>{issue.count}</strong><ArrowUpRight size={13} /></div>)}</div></div><button className="preview-open" onClick={onOpen}>Open live war room <ArrowUpRight size={15} /></button></div>
  </div>;
}

function Metric({ value, label, tone }) { return <div className={`metric ${tone}`}><strong>{value}</strong><span>{label}</span></div>; }

function MapGraphic({ selected = true }) { return <div className="map-graphic"><div className="map-lines" /><div className="map-label">Chandigarh</div><span className="map-dot d1" /><span className="map-dot d2" /><span className="map-dot d3" /><span className="map-dot d4" />{selected && <div className="map-cluster"><b>142</b><small>reports here</small></div>}</div>; }

function AuthModal({ mode, setMode, form, setForm, onSubmit, message, busy, onClose }) {
  const isLogin = mode === 'login';
  return <div className="modal-backdrop" role="presentation"><div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button><div className="modal-lock"><LockKeyhole size={20} /></div><h2 id="auth-title">{isLogin ? 'Open your war room.' : 'Create your workspace.'}</h2><p>{isLogin ? 'Sign in to review reports and add evidence.' : 'Start with a secure admin workspace for your constituency.'}</p><form onSubmit={onSubmit}>{!isLogin && <label>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>}<label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label><label>Password<input type="password" value={form.password} minLength={8} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label>{message && <div className="form-error" role="alert">{message}</div>}<button className="primary-button full" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Opening secure session…' : isLogin ? 'Sign in' : 'Create workspace'} {!busy && <ArrowUpRight size={17} />}</button></form><button className="switch-auth" onClick={() => setMode(isLogin ? 'register' : 'login')} disabled={busy}>{isLogin ? 'Need a workspace? Create one' : 'Already have a workspace? Sign in'}</button></div></div>;
}

function Dashboard({ user, onBack, onLogout, selectedIssue, setSelectedIssue, activeIssue, reportOpen, onOpenReport, setReportOpen, form, setForm, handleReport, reportSaved, reportBusy, reportMessage }) {
  const [reports, setReports] = useState([]);
  const [summary, setSummary] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  useEffect(() => {
    if (!user) {
      setReports([]);
      setSummary(null);
      return undefined;
    }
    let cancelled = false;
    apiFetch('/api/dashboard/summary')
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || 'Unable to load dashboard summary.');
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
          setReports((data.latestReports || []).map(normalizeReport));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSummary({ reportCount: 0, verifiedReports: 0, resolvedThisMonth: 0, activeIssueCount: 0, topIssues: [], topLocationCount: 0 });
          setReports([]);
        }
      });
    return () => { cancelled = true; };
  }, [user, reportSaved]);

  const liveIssues = (summary?.topIssues || []).map((issue, index) => ({ name: issue.name, count: issue.count.toLocaleString(), color: ['coral', 'aqua', 'lime', 'paper'][index % 4], icon: '↗' }));
  const dashboardIssues = user ? liveIssues : [];
  const displayedIssue = dashboardIssues.find((issue) => issue.name === selectedIssue) || dashboardIssues[0] || { name: 'No issue data', count: '0' };
  const publicSurveyHref = summary?.publicSurveySlug ? `/survey/${encodeURIComponent(summary.publicSurveySlug)}` : '';

  const reportRows = reports.map((report) => (
    <div className="report-row" key={report.id}>
      <div className="report-id">{report.id}<small>{report.age}</small></div>
      <div><strong>{report.issue}</strong><small>{report.place}</small></div>
      <span className={report.status === 'Verified' ? 'status verified' : 'status'}>{report.status}</span>
      <button aria-label={`Open ${report.id}`} onClick={() => setSelectedReport(report)}><ArrowUpRight size={16} /></button>
    </div>
  ));

  return <div className="dashboard-shell">
    <header className="dashboard-header"><button className="brand dashboard-brand" onClick={onBack}><span>JanSamvad</span><i /><em>War Room</em></button><div className="dashboard-user"><span>{user ? `${user.name} · ${user.role}` : 'Preview mode'}</span>{user && <button onClick={onLogout}>Sign out</button>}</div></header>
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar"><button className="side-active" onClick={() => scrollTo('dashboard-top')}><Home size={17} />Overview</button><button onClick={() => scrollTo('reports-panel')}><FileImage size={17} />Reports <small>{(summary?.reportCount || 0).toLocaleString()}</small></button><button onClick={() => scrollTo('issues-panel')}><Link2 size={17} />Issues <small>{summary?.activeIssueCount || 0}</small></button><button onClick={() => scrollTo('reports-panel')}><MapPin size={17} />Evidence</button><div className="side-divider" /><button disabled={!publicSurveyHref} title={publicSurveyHref ? 'Open the active public survey' : 'Activate a survey to share it'} onClick={() => publicSurveyHref && window.open(`${window.location.origin}${publicSurveyHref}`, '_blank', 'noopener,noreferrer')}><Link2 size={17} />{publicSurveyHref ? 'Open public form' : 'No live form'}</button><button onClick={onOpenReport}><Plus size={17} />Add report</button><div className="side-footer"><ShieldCheck size={18} /><span>Session protected<br /><small>JWT + rotating refresh</small></span></div></aside>
      <main className="dashboard-main">
        <div className="dashboard-heading" id="dashboard-top"><div><p className="section-label">Constituency overview</p><h1>Good morning{user ? `, ${user.name.split(' ')[0]}` : ''}.</h1></div><div className="dashboard-actions"><button className="ghost-button" disabled={!publicSurveyHref} title={publicSurveyHref ? 'Open the active public survey' : 'Activate a survey to share it'} onClick={() => publicSurveyHref && window.open(`${window.location.origin}${publicSurveyHref}`, '_blank', 'noopener,noreferrer')}><Link2 size={15} /> {publicSurveyHref ? 'Open public form' : 'No live form'}</button><button className="primary-button small" onClick={onOpenReport}><Plus size={16} /> Add report</button></div></div>
        <div className="live-stats"><Metric value={(summary?.reportCount || 0).toLocaleString()} label="reports" tone="aqua" /><Metric value={(summary?.verifiedReports || 0).toLocaleString()} label="verified" tone="lime" /><Metric value={(summary?.activeIssueCount || 0).toLocaleString()} label="active issues" tone="coral" /><Metric value={(summary?.resolvedThisMonth || 0).toLocaleString()} label="resolved this month" tone="paper" /></div>
        {user ? <SurveyWorkspace /> : <div className="preview-survey-note"><Link2 size={18} /><div><strong>Public survey link is ready</strong><span>Open the form to see the respondent experience. Sign in to monitor responses and copy the link.</span></div><a href="/survey/chandigarh-issues" target="_blank" rel="noreferrer">Try the form <ArrowUpRight size={15} /></a></div>}
        <div className="filter-row"><span>Filter issues</span>{dashboardIssues.length ? dashboardIssues.map((issue) => <button key={issue.name} className={selectedIssue === issue.name ? 'filter active' : 'filter'} onClick={() => setSelectedIssue(issue.name)}>{issue.name}</button>) : <span>No issue signals yet.</span>}</div>
        <div className="dashboard-grid"><section className="map-panel"><div className="panel-heading"><div><p className="section-label">Reports by location</p><h2>Where people need help</h2></div><span className="location-select">{summary?.topLocation || 'No locations yet'} <ChevronDown size={15} /></span></div><MapGraphic selected={Boolean(summary?.topLocationCount)} /><div className="map-caption"><span><i className="legend-dot" />Active cluster · {summary?.topLocationCount || 0}</span><span>Use the issue filters to inspect the report trail</span></div></section><section className="issues-panel" id="issues-panel"><div className="panel-heading"><div><p className="section-label">Signal / {displayedIssue.name}</p><h2>Top issues</h2></div><span className="panel-count">{summary?.activeIssueCount || 0} live</span></div><div className="issue-list">{dashboardIssues.length ? dashboardIssues.map((issue, index) => <button key={issue.name} className={selectedIssue === issue.name ? 'issue-row selected' : 'issue-row'} onClick={() => setSelectedIssue(issue.name)}><span className="issue-number">{String(index + 1).padStart(2, '0')}</span><span className="issue-name">{issue.name}</span><strong>{issue.count}</strong><ArrowUpRight size={16} /></button>) : <div className="workspace-empty">No issue responses have been captured yet.</div>}</div><div className="issue-insight"><Check size={16} /> {dashboardIssues.length ? `${displayedIssue.name} is the clearest signal in the current data.` : 'Issue insights will appear after responses arrive.'}</div></section></div>
        <section className="reports-panel" id="reports-panel"><div className="panel-heading"><div><p className="section-label">Latest evidence</p><h2>Open records</h2></div><button className="text-button" onClick={() => scrollTo('reports-panel')}>View all <ArrowUpRight size={16} /></button></div><div className="report-table">{reports.length ? reportRows : <div className="empty-reports">No reports yet. Add the first public issue to start the queue.</div>}</div></section>
      </main>
    </div>
    {reportOpen && <ReportModal form={form} setForm={setForm} onClose={() => setReportOpen(false)} onSubmit={handleReport} saved={reportSaved} busy={reportBusy} message={reportMessage} />}
    {selectedReport && <ReportDetailModal report={selectedReport} onClose={() => setSelectedReport(null)} />}
  </div>;
}

function ReportDetailModal({ report, onClose }) {
  return <div className="modal-backdrop"><div className="report-modal report-detail-modal" role="dialog" aria-modal="true" aria-labelledby="report-detail-title"><button className="modal-close" onClick={onClose} aria-label="Close report details"><X size={19} /></button><p className="section-label">{report.id} / {report.status}</p><h2 id="report-detail-title">{report.issue}</h2><p className="report-detail-place">{report.place} · {report.age}</p><div className="report-detail-copy">{report.detail}</div><button className="primary-button full" onClick={onClose}>Back to records <ArrowUpRight size={17} /></button></div></div>;
}

function ReportModal({ form, setForm, onClose, onSubmit, saved, busy, message }) { return <div className="modal-backdrop"><div className="report-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={onClose} aria-label="Close report form"><X size={19} /></button>{saved ? <div className="success-state"><div className="modal-lock success"><Check size={23} /></div><h2>Report received.</h2><p>Your report has been added to the live queue for verification.</p><button className="primary-button full" onClick={onClose}>Back to the war room <ArrowUpRight size={17} /></button></div> : <><p className="section-label">New report</p><h2>Add a public issue.</h2><p>Capture the issue while the context is fresh. Evidence uploads can be connected later.</p><form onSubmit={onSubmit}><label>Issue<select value={form.issue} onChange={(event) => setForm({ ...form, issue: event.target.value })}>{issueData.map((issue) => <option key={issue.name}>{issue.name}</option>)}</select></label><label>Location<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} required /></label><label>Describe the issue<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What is happening, and where?" required /></label><div className="evidence-tools"><button type="button" disabled title="File storage is not connected yet"><FileImage size={16} /> Photo upload · later</button><button type="button" disabled title="Voice storage is not connected yet"><Mic size={16} /> Voice note · later</button></div>{message && <div className="form-error" role="alert">{message}</div>}<button className="primary-button full" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Submitting report…' : 'Submit report'} {!busy && <ArrowUpRight size={17} />}</button></form></>}</div></div>; }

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
        setSurvey(data.survey);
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
  if (!survey) return <div className="public-survey-shell"><div className="survey-error"><p className="section-label">JanSamvad survey</p><h1>We could not open this form.</h1><p>{message}</p><a href="/">Return to JanSamvad <ArrowUpRight size={16} /></a></div></div>;
  if (referenceCode) return <div className="public-survey-shell"><div className="survey-success"><div className="modal-lock success"><Check size={23} /></div><p className="section-label">Response received</p><h1>Thank you for speaking up.</h1><p>Your response is now in the local action queue. Keep this reference for follow-up.</p><strong>{referenceCode}</strong><a href="/">Return to JanSamvad <ArrowUpRight size={16} /></a></div></div>;

  return <div className="public-survey-shell"><header className="public-survey-header"><a className="survey-logo" href="/">JanSamvad <span>/ War Room</span></a><span>Public survey</span></header><main className="public-survey-main"><div className="survey-intro"><p className="section-label">{survey.location} / Community voice</p><h1>{survey.title}</h1><p>{survey.description}</p><div className="survey-trust"><ShieldCheck size={17} /> Your response goes directly to the local review team.</div></div><form className="public-survey-form" onSubmit={submit}>{survey.fields.map((field) => <SurveyField key={field.key} field={field} value={answers[field.key]} setAnswer={setAnswer} toggleMulti={toggleMulti} />)}{message && <div className="form-error" role="alert">{message}</div>}<button className="primary-button survey-submit" type="submit" disabled={busy}>{busy ? 'Sending response…' : 'Submit response'} {!busy && <ArrowUpRight size={17} />}</button><p className="survey-privacy">Please do not share passwords, financial details, or emergency information in this form.</p></form></main></div>;
}

function SurveyField({ field, value, setAnswer, toggleMulti }) {
  if (field.type === 'single_choice') return <fieldset className="survey-field"><legend>{field.label}{field.required && <span> *</span>}</legend><div className="choice-grid">{field.options.map((option) => <label className={value === option ? 'choice-card selected' : 'choice-card'} key={option}><input type="radio" name={field.key} checked={value === option} onChange={() => setAnswer(field.key, option)} required={field.required && !value} /><span>{option}</span></label>)}</div></fieldset>;
  if (field.type === 'multi_choice') return <fieldset className="survey-field"><legend>{field.label}{field.required && <span> *</span>}</legend><div className="choice-grid">{field.options.map((option) => <label className={value?.includes(option) ? 'choice-card selected' : 'choice-card'} key={option}><input type="checkbox" checked={value?.includes(option) || false} onChange={() => toggleMulti(field.key, option)} /><span>{option}</span></label>)}</div></fieldset>;
  return <label className="survey-field">{field.label}{field.required && <span> *</span>}{field.type === 'long_text' ? <textarea value={value || ''} onChange={(event) => setAnswer(field.key, event.target.value)} required={field.required} placeholder="Write a clear description…" /> : <input value={value || ''} onChange={(event) => setAnswer(field.key, event.target.value)} required={field.required} />}</label>;
}

function SurveyWorkspace() {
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
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSurveyId, setEditingSurveyId] = useState('');
  const [createForm, setCreateForm] = useState({ title: '', description: '', location: 'Chandigarh' });
  const [createFields, setCreateFields] = useState(defaultSurveyFields.map((field) => ({ ...field, options: [...field.options] })));
  const survey = surveys.find((item) => item.id === selectedSurveyId) || surveys[0];
  const activeSurveyId = survey?.id || '';

  async function loadSurveys(signal) {
    const response = await apiFetch('/api/admin/surveys', { signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to load surveys.');
    }
    const data = await response.json();
    setSurveys(data.surveys || []);
    setSelectedSurveyId((current) => data.surveys?.some((item) => item.id === current) ? current : data.surveys?.[0]?.id || '');
  }

  async function loadSubmissions(surveyId = activeSurveyId, signal) {
    if (!surveyId) return;
    const params = new URLSearchParams({ page: String(filters.page), limit: '10' });
    if (submissionCursor) params.set('cursor', submissionCursor);
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.status) params.set('status', filters.status);
    if (filters.assignedTo) params.set('assignedTo', filters.assignedTo);
    const response = await apiFetch(`/api/admin/surveys/${surveyId}/submissions?${params}`, { signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to load survey responses.');
    }
    const data = await response.json();
    setSubmissions(data.submissions || []);
    setSubmissionMeta((current) => ({
      total: data.total ?? current.total,
      page: data.page ?? filters.page,
      pages: data.pages ?? current.pages,
      nextCursor: data.nextCursor || null,
    }));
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
  useEffect(() => { const timer = setTimeout(() => setFilters((current) => current.q === searchText ? current : ({ ...current, q: searchText, page: 1 })), 250); return () => clearTimeout(timer); }, [searchText]);
  const filterSignature = `${activeSurveyId}|${filters.q}|${filters.status}|${filters.assignedTo}`;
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
    loadSubmissions(activeSurveyId, controller.signal).catch((error) => {
      if (error.name !== 'AbortError') setNotice(error.message || 'Unable to load survey responses.');
    });
    return () => controller.abort();
  }, [activeSurveyId, filters.q, filters.status, filters.assignedTo, filters.page, submissionCursor]);

  async function copyLink() {
    if (!survey) return;
    const link = `${window.location.origin}/survey/${survey.slug}`;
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

  async function updateStatus(id, status) {
    await updateSubmission(id, { status });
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

  async function saveSurvey(event) {
    event.preventDefault();
    const isEditing = Boolean(editingSurveyId);
    try {
      const response = await apiFetch(isEditing ? `/api/admin/surveys/${editingSurveyId}` : '/api/admin/surveys', { method: isEditing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...createForm, fields: createFields }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNotice(data.message || 'Unable to save survey.');
        return;
      }
      setCreateOpen(false);
      setEditingSurveyId('');
      setCreateForm({ title: '', description: '', location: 'Chandigarh' });
      setCreateFields(defaultSurveyFields.map((field) => ({ ...field, options: [...field.options] })));
      setSelectedSurveyId(data.survey?.id || selectedSurveyId);
      setNotice(isEditing ? 'Survey changes saved.' : 'Draft survey created. Activate it when the questions are ready.');
      await loadSurveys();
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message || 'Unable to save survey.');
    }
  }

  async function updateSurveyStatus(status) {
    if (!survey) return;
    try {
      const response = await apiFetch(`/api/admin/surveys/${survey.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNotice(data.message || 'Unable to update survey status.');
        return;
      }
      setNotice(status === 'active' ? 'Survey is live and ready to share.' : `Survey moved to ${status}.`);
      await loadSurveys();
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message || 'Unable to update survey status.');
    }
  }

  async function downloadCsv() {
    if (!survey) return;
    try {
      const response = await apiFetch(`/api/admin/surveys/${survey.id}/submissions/export.csv`);
      if (!response.ok) return setNotice('Unable to export responses.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${survey.slug}-responses.csv`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice('CSV export downloaded.');
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(error instanceof TypeError ? 'The API is unreachable. Start the backend and try again.' : error.message || 'Unable to export responses.');
    }
  }

  const openNewSurvey = () => { setEditingSurveyId(''); setCreateForm({ title: '', description: '', location: 'Chandigarh' }); setCreateFields(defaultSurveyFields.map((field) => ({ ...field, options: [...field.options] }))); setCreateOpen(true); setNotice(''); };
  const openEditSurvey = () => { if (!survey) return; setEditingSurveyId(survey.id); setCreateForm({ title: survey.title, description: survey.description || '', location: survey.location || '' }); setCreateFields(survey.fields.map((field, index) => ({ ...field, order: index + 1, options: [...(field.options || [])] }))); setCreateOpen(true); setNotice(''); };
  if (!survey) return <section className="survey-workspace"><div className="survey-workspace-heading"><div><p className="section-label">Public collection</p><h2>Survey link and responses</h2></div><button className="ghost-button" onClick={openNewSurvey}><Plus size={15} /> New survey</button></div>{createOpen && <CreateSurveyForm form={createForm} setForm={setCreateForm} fields={createFields} setFields={setCreateFields} onSubmit={saveSurvey} submitLabel="Create draft" />}</section>;
  const shareUrl = `${window.location.origin}/survey/${survey.slug}`;
  return <section className="survey-workspace"><div className="survey-workspace-heading"><div><p className="section-label">Public collection</p><h2>Survey link and responses</h2></div><div className="survey-heading-actions"><select className="survey-picker" value={survey.id} onChange={(event) => { setSelectedSurveyId(event.target.value); setFilters((current) => ({ ...current, page: 1 })); }} aria-label="Choose survey">{surveys.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select><select className="survey-status-select" value={survey.status} onChange={(event) => updateSurveyStatus(event.target.value)} aria-label="Survey status"><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option><option value="closed">Closed</option></select><button className="ghost-button" onClick={openEditSurvey}>Edit survey</button><button className="ghost-button" onClick={openNewSurvey}><Plus size={15} /> New survey</button></div></div>{createOpen && <CreateSurveyForm form={createForm} setForm={setCreateForm} fields={createFields} setFields={setCreateFields} onSubmit={saveSurvey} submitLabel="Save survey" />}<div className="survey-link-card"><div><strong>{survey.title}</strong><span>{survey.responseCount} responses · {survey.location}</span></div><div className="survey-link-actions">{survey.status === 'active' ? <code>{shareUrl}</code> : <span className="survey-draft-note">Activate to share this survey.</span>}{survey.status === 'active' && <button className="ghost-button" onClick={copyLink}><Link2 size={15} /> {notice === 'Share link copied.' ? 'Copied' : 'Copy link'}</button>}{survey.status === 'active' && <a className="outline-button dark" href={shareUrl} target="_blank" rel="noreferrer">Open form <ArrowUpRight size={15} /></a>}</div></div>{notice && <p className="survey-notice">{notice}</p>}<div className="submission-toolbar"><label className="submission-search"><Search size={15} /><input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search responses" /></label><select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} aria-label="Filter by response status"><option value="">All statuses</option><option value="new">New</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select><select value={filters.assignedTo} onChange={(event) => setFilters((current) => ({ ...current, assignedTo: event.target.value, page: 1 }))} aria-label="Filter by assignee"><option value="">All assignees</option><option value="unassigned">Unassigned</option>{members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select><button className="ghost-button" onClick={downloadCsv}><Download size={15} /> Export CSV</button></div><div className="submission-heading"><div><p className="section-label">Response queue</p><h3>{submissionMeta.total} captured responses</h3></div><span>Page {submissionMeta.page} of {submissionMeta.pages}</span></div><div className="submission-list">{submissions.length ? submissions.map((submission) => <div className="submission-row" key={submission._id}><div><strong>{submission.referenceCode}</strong><span>{new Date(submission.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span><small>{submission.assignedTo?.name || 'Unassigned'}</small></div><div className="submission-answer">{Object.entries(submission.answers || {}).slice(0, 2).map(([key, answer]) => <span key={key}><b>{(submission.questionSnapshot?.find((question) => question.key === key)?.label || key.replaceAll('_', ' '))}</b> {Array.isArray(answer) ? answer.join(', ') : answer}</span>)}<input className="submission-note" value={submission.internalNotes || ''} onChange={(event) => setSubmissions((current) => current.map((item) => item._id === submission._id ? { ...item, internalNotes: event.target.value } : item))} onBlur={(event) => updateSubmission(submission._id, { internalNotes: event.target.value })} placeholder="Add internal note" /></div><div className="submission-controls"><select value={submission.status} onChange={(event) => updateStatus(submission._id, event.target.value)} aria-label={`Update ${submission.referenceCode} status`}><option value="new">New</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select><select value={submission.assignedTo?._id || ''} onChange={(event) => updateSubmission(submission._id, { assignedTo: event.target.value })} aria-label={`Assign ${submission.referenceCode}`}><option value="">Unassigned</option>{members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></div></div>) : <div className="workspace-empty">No responses match these filters.</div>}</div><div className="submission-pagination"><button className="ghost-button" disabled={cursorHistory.length === 0} onClick={() => { const previousCursor = cursorHistory.at(-1) || ''; setCursorHistory((current) => current.slice(0, -1)); setSubmissionCursor(previousCursor); setFilters((current) => ({ ...current, page: Math.max(current.page - 1, 1) })); }}><ChevronLeft size={15} /> Previous</button><span>{submissionMeta.total ? `${(submissionMeta.page - 1) * 10 + 1}–${Math.min(submissionMeta.page * 10, submissionMeta.total)} of ${submissionMeta.total}` : '0 responses'}</span><button className="ghost-button" disabled={!submissionMeta.nextCursor} onClick={() => { setCursorHistory((current) => [...current, submissionCursor]); setSubmissionCursor(submissionMeta.nextCursor); setFilters((current) => ({ ...current, page: current.page + 1 })); }}>Next <ChevronRight size={15} /></button></div></section>;
}

function CreateSurveyForm({ form, setForm, fields, setFields, onSubmit, submitLabel = 'Create draft' }) {
  const updateField = (index, changes) => setFields((current) => current.map((field, fieldIndex) => fieldIndex === index ? { ...field, ...changes } : field));
  const addField = () => setFields((current) => [...current, { key: `question_${current.length + 1}`, label: '', type: 'short_text', required: false, order: current.length + 1, options: [] }]);
  const removeField = (index) => setFields((current) => current.filter((_field, fieldIndex) => fieldIndex !== index));
  return <form className="new-survey-form" onSubmit={onSubmit}><div><p className="section-label">Survey editor</p><strong>Build the questions stored in MongoDB.</strong></div><label>Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Ward 12 listening survey" required /></label><label>Location<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} required /></label><label>Description<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What do you want residents to tell you?" /></label><div className="question-editor-list"><div className="question-editor-heading"><strong>Questions</strong><button type="button" className="ghost-button" onClick={addField}><Plus size={14} /> Add question</button></div>{fields.map((field, index) => <div className="question-editor" key={`${field.key}-${index}`}><div className="question-editor-top"><strong>Question {index + 1}</strong><button type="button" className="question-remove" onClick={() => removeField(index)} disabled={fields.length === 1}>Remove</button></div><input value={field.label} onChange={(event) => updateField(index, { label: event.target.value })} placeholder="Question label" required /><div className="question-editor-grid"><input value={field.key} onChange={(event) => updateField(index, { key: event.target.value })} placeholder="key_name" required /><select value={field.type} onChange={(event) => updateField(index, { type: event.target.value, options: ['single_choice', 'multi_choice'].includes(event.target.value) ? field.options?.length ? field.options : ['', ''] : [] })}><option value="short_text">Short text</option><option value="long_text">Long text</option><option value="single_choice">Single choice</option><option value="multi_choice">Multiple choice</option></select><label className="required-toggle"><input type="checkbox" checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} /> Required</label></div>{['single_choice', 'multi_choice'].includes(field.type) && <textarea value={(field.options || []).join('\n')} onChange={(event) => updateField(index, { options: event.target.value.split('\n') })} placeholder="One option per line" required />}</div>)}</div><button className="primary-button small" type="submit">{submitLabel} <ArrowUpRight size={15} /></button></form>;
}

createRoot(document.getElementById('root')).render(<App />);
