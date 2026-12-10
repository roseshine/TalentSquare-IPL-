import { useEffect, useState } from 'react';

import DATA from './data.js';
import { apiFieldErrors, requestApi } from './api.js';
import { Icon } from './Icon.jsx';
import { Link, SUBMIT_PATH, navigate, readStored } from './navigation.jsx';
import { Breadcrumb, EmptyState, Field, InfoRow, Notice, PageHeader, Panel, focusError, formErrors } from './components.jsx';
import { ExploreCompetitionsPage, Footer, HeroSection, Navbar, RankingsSection, mapCompetitionRecord } from './SiteComponents.jsx';
import { ParticipantCompetitionActions } from './CompetitionActivity.jsx';
import { Directory as JobFairsDirectory, Detail as JobFairDetail } from './JobFairs.jsx';
import { WorkspacePage } from './Workspace.jsx';
import { AdminConsole } from './AdminConsole.jsx';

const sectionPaths = { hero: '/', competitions: '/competitions', jobfairs: '/job-fairs', rankings: '/rankings', workspace: '/workspace',
  participant: '/workspace?role=participant', organizer: '/workspace?role=organizer', recruiter: '/workspace?role=recruiter' };
const authPath = (view) => view === 'login' ? '/login' : view === 'forgot-password' ? '/login?view=recovery' :
  '/signup' + (['participant', 'organizer', 'recruiter'].includes(view) ? '?role=' + view : '');
const titles = { '/': 'Discover your next opportunity', '/login': 'Login', '/signup': 'Create your account',
  '/forgot-password': 'Password recovery', '/competitions': 'Explore CSE Competitions', '/job-fairs': 'Job fairs',
  '/rankings': 'Rankings', '/workspace': 'My workspace', '/admin': 'Admin workspace',
  '/organizer/competitions/new': 'Create competition', '/help': 'Help & contact', '/privacy': 'Privacy policy', '/terms': 'Terms of use',
  '/preview/access-denied': 'Access restricted', '/preview/loading': 'Loading preview' };

function PreviewNotice() {
  return <p className="preview-notice"><Icon name="info" className="w-4 h-4" />Sign in to keep competition and job fair bookmarks and registrations in your account.</p>;
}
const signupRoles = [
  { value: 'participant', label: 'Participant', icon: 'trophy', description: 'Enter competitions and attend job fairs.' },
  { value: 'recruiter', label: 'Recruiter', icon: 'briefcase', description: 'Create a recruiter profile and explore talent.' },
  { value: 'organizer', label: 'Organizer', icon: 'rocket', description: 'Submit competitions and organize job fairs.' }
];

function AuthPage({ mode, search }) {
  const params = new URLSearchParams(search);
  const selected = params.get('role');
  const selectedRole = signupRoles.find(role => role.value === selected);
  const role = selectedRole?.value;
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === 'signup', isForgot = mode === 'forgot-password';
  const chooseRole = isSignup && !role;
  const next = params.get('next');
  const adminNext = next === '/admin' || next?.startsWith('/admin?');
  const safeNext = next && (next.startsWith('/competitions/') || next.startsWith('/job-fairs/') || next === SUBMIT_PATH || adminNext) ? next : null;
  const signupPath = value => {
    const query = new URLSearchParams();
    if (value) query.set('role', value);
    if (safeNext) query.set('next', safeNext);
    return query.size ? '/signup?' + query : '/signup';
  };
  const afterAuth = account => {
    if (account.profile_setup_pending && !adminNext) {
      const setupRole = role || (safeNext === SUBMIT_PATH ? 'organizer' : account.role);
      const query = new URLSearchParams({ role: account.role, tab: 'profile', setupRole });
      return '/workspace?' + query;
    }
    return adminNext || safeNext === SUBMIT_PATH ? safeNext : '/workspace?role=' + encodeURIComponent(account.role);
  };
  const title = chooseRole ? 'Choose your role' : isSignup ? 'Create your ' + selectedRole.label + ' account' : isForgot ? 'Forgot your password?' : 'Welcome back';
  const description = chooseRole ? 'Choose how you want to use Talent Square.' : isSignup ? 'Add your other details after signing up.' : isForgot ?
    'Enter your account email to start your recovery.' : 'Your next challenge, connection, and breakthrough await.';
  const field = (name, label, extra = {}) => <Field name={name} label={label} value={values[name] || ''} error={errors[name]}
    onChange={(e) => { setValues(v => ({ ...v, [name]: e.target.value })); setErrors(x => ({ ...x, [name]: '' })); setNotice(''); setNoticeError(false); }} {...extra} />;
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const invalid = formErrors(form);
    if (!isForgot && isSignup && (values.password || '').length < 8) invalid.password = 'Use at least 8 characters.';
    if (Object.keys(invalid).length) { setErrors(invalid); focusError(form, invalid); return; }
    setBusy(true);
    setNotice('');
    setNoticeError(false);
    try {
      if (isForgot) {
        const result = await requestApi('/auth/password/forgot/', {method:'POST', body:{email:values.email}});
        setNotice(result.detail + (result.delivery_mode === 'local' ? ' Local development mode: messages are saved in the project’s private backend/.runtime/node-emails folder; nothing is sent to your email inbox.' : ' Check your inbox and spam folder.'));
        return;
      }
      if (isSignup) {
        const result = await requestApi('/auth/register/?role=' + encodeURIComponent(role), {
          method: 'POST', body: { name: values.name, email: values.email, password: values.password }
        });
        navigate(afterAuth(result));
      } else {
        const result = await requestApi('/auth/login/', {
          method: 'POST',
          body: { email: values.email, password: values.password },
          signal: AbortSignal.timeout(10000)
        });
        navigate(afterAuth(result));
      }
    } catch (error) {
      const fieldErrors = apiFieldErrors(error.data);
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
      if (error.name === 'TimeoutError') {
        setNotice('The account service took too long to respond. Please try again.');
      } else if (!isSignup && !isForgot && error.status === 403 && error.data?.code !== 'invalid_credentials') {
        setNotice('Could not verify this sign-in. Make sure cookies are enabled and try again.');
      } else {
        setNotice(error.data ? error.message : 'Could not connect to the account service. Check that Talent Square is running and try again.');
      }
      setNoticeError(true);
    } finally {
      setBusy(false);
    }
  }
  return <div className="auth-page bg-radial-gradient"><div className="page-container">
    <Breadcrumb label={isSignup ? 'Sign up' : isForgot ? 'Password recovery' : 'Login'} />
    <div className="auth-layout">
      <aside className="auth-story">
        <span className="eyebrow"><Icon name="zap" className="w-4 h-4" />YOUR NEXT CHAPTER</span>
        <h1>{isForgot ? <>Let's get you{' '}<br /><span className="gradient-text-hero">back on track.</span></> :
          <>Big ideas.{' '}<br />Bold ambitions.{' '}<br /><span className="gradient-text-hero">Your sphere.</span></>}</h1>
        <p>One community to challenge yourself, showcase your talent, and discover what comes next.</p>
        <div className="auth-benefits">
          <InfoRow icon="trophy" label="Challenge yourself" value="Find competitions that match your skills" />
          <InfoRow icon="briefcase" label="Make your next move" value="Meet companies looking for talent like you" />
          <InfoRow icon="trendingup" label="Let your work speak" value="Build a profile around your achievements" />
        </div>
        <div className="auth-story-bottom"><div className="avatar-stack">{['AR','SK','DC','PS'].map(s => <span key={s}>{s}</span>)}</div><p>A community built for<br /><strong>builders, thinkers & doers.</strong></p></div>
      </aside>
      <section className="auth-card glass-modal">
        <div className="form-icon"><Icon name={isSignup ? 'sparkles' : isForgot ? 'shieldcheck' : 'user'} className="w-6 h-6" /></div>
        <h2>{title}</h2><p className="form-description">{description}</p>
        {chooseRole ? <ul className="role-options" aria-label="Account roles">
          {signupRoles.map(option => <li key={option.value}>
            <Link to={signupPath(option.value)} className="role-option">
              <Icon name={option.icon} className="w-5 h-5" />
              <strong>{option.label}</strong><span>{option.description}</span>
            </Link>
          </li>)}
        </ul> : <>
        {isSignup && <Link className="inline-link" to={signupPath()}>Choose a different role</Link>}
        <form onSubmit={submit} noValidate className="page-form">
          {isSignup && field('name', 'Name', { autoComplete: 'name', placeholder: 'Your full name', maxLength: 150 })}
          {field('email', 'Email address', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' })}
          {!isForgot && field('password', 'Password', { type: 'password', autoComplete: isSignup ? 'new-password' : 'current-password', placeholder: isSignup ? 'Create a strong password' : 'Enter your password', minLength: isSignup ? 8 : undefined, hint: isSignup ? 'Use at least 8 characters.' : undefined })}
          {!isSignup && !isForgot && <div className="form-links"><span>Good to see you again.</span><Link to={'/login?view=recovery' + (safeNext ? '&next=' + encodeURIComponent(safeNext) : '')}>Forgot password?</Link></div>}
          {notice && <Notice error={noticeError}>{notice}{safeNext && !noticeError && <Link className="inline-link" to={safeNext}>Return to your event <Icon name="arrowright" className="w-4 h-4" /></Link>}</Notice>}
          <button className="button-primary full-width" disabled={busy} type="submit">{busy ? 'Please wait…' : isForgot ? 'Request reset link' : isSignup ? 'Create account' : 'Login'}<Icon name="arrowright" className="w-4 h-4" /></button>
        </form>
        </>}
        <p className="auth-switch">{isSignup ? 'Already part of the community? ' : isForgot ? 'Remember your password? ' : 'New to Talent Square? '}
          <Link to={(isSignup || isForgot ? '/login' : '/signup') + (safeNext ? '?next=' + encodeURIComponent(safeNext) : '')}>{isSignup || isForgot ? 'Login' : 'Create an account'} <span aria-hidden="true">→</span></Link></p>
        {!isForgot && <PreviewNotice />}
        <Link className="inline-link" to={'/workspace?role=' + (role || 'participant')}>Explore the workspace preview <Icon name="arrowright" className="w-4 h-4" /></Link>
      </section>
    </div>
  </div></div>;
}

function ResetPasswordPage({search}) {
  const params = new URLSearchParams(search), uid = params.get('uid'), token = params.get('token');
  const [values,setValues] = useState({new_password:'',confirm_password:''});
  const [errors,setErrors] = useState({}), [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false), [complete,setComplete] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const invalid = formErrors(event.currentTarget);
    if(values.new_password !== values.confirm_password)invalid.confirm_password='Passwords do not match.';
    if(Object.keys(invalid).length){setErrors(invalid);focusError(event.currentTarget,invalid);return;}
    setBusy(true);setNotice('');setErrors({});
    try {
      await requestApi('/auth/password/reset/',{method:'POST',body:{uid,token,...values}});
      setValues({new_password:'',confirm_password:''});setComplete(true);
      window.history.replaceState({},'', '/login?view=reset');
    } catch(error) {
      setErrors(apiFieldErrors(error.data));
      setNotice(error.data ? error.message : 'Could not connect to the account service. Please try again.');
    } finally {setBusy(false);}
  }
  return <div className="auth-page bg-radial-gradient"><div className="page-container">
    <Breadcrumb label="Reset password"/>
    <div className="auth-layout"><aside className="auth-story reset-story glass-panel">
      <span className="eyebrow"><Icon name="shieldcheck" className="w-4 h-4"/>YOUR ACCOUNT, PROTECTED</span>
      <h1>A fresh start.<br/><span className="gradient-text-hero">Back to your sphere.</span></h1>
      <p>Choose a strong password you haven’t used elsewhere. Your account and saved profile stay in place.</p>
    </aside><section className="auth-card glass-modal">
      <div className="form-icon"><Icon name="shieldcheck" className="w-6 h-6"/></div>
      <h2>{complete?'Password updated':'Choose a new password'}</h2>
      {complete?<><Notice>Your password was updated. Sign in with your registered email and new password.</Notice><Link className="button-primary full-width" to="/login">Go to login</Link></>:
        !uid||!token?<><Notice error>This reset link is incomplete. Request a new one.</Notice><Link className="button-primary full-width" to="/login?view=recovery">Request a reset link</Link></>:
        <><p className="form-description">Reset links expire after one hour and can only be used once.</p>
        <form className="page-form" noValidate onSubmit={submit}>
          {['new_password','confirm_password'].map(name=><Field key={name} name={name} type="password" label={name==='new_password'?'New password':'Confirm new password'} autoComplete="new-password" value={values[name]} error={errors[name]} hint={name==='new_password'?'Use at least 8 characters. Avoid common passwords or personal details.':undefined} onChange={event=>{setValues(v=>({...v,[name]:event.target.value}));setErrors(e=>({...e,[name]:''}));}}/>)}
          {notice&&<Notice error>{notice}</Notice>}
          <button className="button-primary full-width" type="submit" disabled={busy}>{busy?'Updating password…':'Save new password'}</button>
        </form><Link className="inline-link" to="/login?view=recovery">Request a new reset link</Link></>}
    </section></div>
  </div></div>;
}

function SaveButton({ id, label = 'Save event' }) {
  const [saved, setSaved] = useState(() => { const items = readStored('talentsphere-saved', []); return Array.isArray(items) && items.includes(id); });
  const [error, setError] = useState('');
  function toggle() {
    const stored = readStored('talentsphere-saved', []);
    const items = Array.isArray(stored) ? stored : [];
    try { localStorage.setItem('talentsphere-saved', JSON.stringify(saved ? items.filter(x => x !== id) : [...new Set([...items, id])]));
      setSaved(!saved); setError(''); } catch { setError('Your browser could not save this event.'); }
  }
  return <><button className="button-secondary full-width" onClick={toggle} aria-pressed={saved}><Icon name={saved ? 'checkcircle2' : 'sparkles'} className="w-4 h-4" />{saved ? 'Saved on this device' : label}</button>{error && <p role="alert" className="field-error">{error}</p>}</>;
}

function CompetitionDetails({ competitionId }) {
  const [tab, setTab] = useState('Overview');
  const [competition, setCompetition] = useState(null);
  const [loadState, setLoadState] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    requestApi(`/competitions/${encodeURIComponent(competitionId)}/`, { signal: controller.signal })
      .then(record => {
        if (controller.signal.aborted) return;
        setCompetition(mapCompetitionRecord(record));
        setLoadState('ready');
      }).catch(error => {
        if (!controller.signal.aborted) setLoadState(error.status === 404 ? 'not-found' : 'error');
      });
    return () => controller.abort();
  }, [competitionId, attempt]);
  const c = competition;
  useEffect(() => { if (c) document.title = c.title + ' · Talent Square'; }, [c]);
  if (loadState === 'loading') return <div className="competition-state page-container" role="status"><span className="loading-ring"/><h2>Loading competition details</h2></div>;
  if (loadState === 'not-found') return <NotFound />;
  if (loadState === 'error' || !c) return <div className="competition-state page-container" role="alert">
    <h2>Competition details could not be loaded</h2><p>Try loading this competition again.</p>
    <button type="button" className="button-secondary" onClick={() => { setLoadState('loading'); setAttempt(value => value + 1); }}>Retry</button>
  </div>;
  const display = value => value === undefined || value === null || value === '' ? 'Not provided' : value;
  const detailDate = value => {
    if (!value) return 'Not provided';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const category = DATA.categories.find(item => item.id === c.category)?.name || c.type || 'CSE competition';
  return <>
    <PageHeader eyebrow={category} title={c.title} description={'Organizer: ' + display(c.organizer)} icon="trophy" parent={{ to: '/competitions', label: 'Competitions' }}>
      <div className="detail-emblem"><Icon name={c.category === 'ai-ml' ? 'brain' : c.category === 'hackathon' ? 'rocket' : 'code2'} className="w-16 h-16" /></div>
    </PageHeader>
    <div className="page-container detail-layout">
      <div className="detail-main">
        <p className="preview-notice"><Icon name="shieldcheck" className="w-4 h-4" />The organizer submitted this listing and staff approved it for publication.</p>
        <div className="detail-stats"><InfoRow icon="trophy" label="Prize pool" value={display(c.prizePool)} /><InfoRow icon="users" label="Team size" value={display(c.teamSize)} /><InfoRow icon="mappin" label="Format" value={display(c.mode)} /></div>
        <div className="page-tabs" role="tablist" aria-label="Competition information">{['Overview', 'Schedule', 'Guidelines'].map(t =>
          <button role="tab" id={'contest-tab-' + t} aria-controls="contest-tab-content" aria-selected={tab === t} key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}
            onKeyDown={e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); const tabs = ['Overview', 'Schedule', 'Guidelines']; const next = tabs[(tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; setTab(next); document.getElementById('contest-tab-' + next)?.focus(); } }}>{t}</button>)}</div>
        <div role="tabpanel" id="contest-tab-content" aria-labelledby={'contest-tab-' + tab}>
          {tab === 'Overview' && <><Panel title="About this competition" icon="sparkles"><p>{display(c.description)}</p>{Array.isArray(c.tags) && c.tags.length > 0 && <div className="tag-list">{c.tags.map((t, index) => <span key={`${t}-${index}`}>{t}</span>)}</div>}</Panel>
            <Panel title="Eligibility and host" icon="users"><InfoRow icon="users" label="Eligibility" value={display(c.eligibility)} /><InfoRow icon="building2" label="Host institution or organization" value={display(c.hostOrganization || c.university)} /><InfoRow icon="users" label="Organizer" value={display(c.organizer)} /><InfoRow icon="users" label="Team size" value={display(c.teamSize)} /><InfoRow icon="trophy" label="Registration fee" value={display(c.registrationFee)} /></Panel>
            <Panel title="Competition location" icon="layoutgrid"><InfoRow icon="mappin" label="Location" value={display(c.location)} /><InfoRow icon="building2" label="Institution affiliation" value={display(c.institutionAffiliation)} /></Panel></>}
          {tab === 'Schedule' && <Panel title="Mark your calendar" icon="calendar"><ol className="timeline">
            {c.registrationOpensAt && <li><span>01</span><div><h3>Registration opens</h3><p>{detailDate(c.registrationOpensAt)}</p></div></li>}
            <li><span>02</span><div><h3>Registration deadline</h3><p>{detailDate(c.deadline)}</p></div></li>
            <li><span>03</span><div><h3>Competition date</h3><p>{c.date || detailDate(c.targetDate)}</p></div></li>
          </ol></Panel>}
          {tab === 'Guidelines' && <Panel title="Eligibility and requirements" icon="shieldcheck"><p>{display(c.eligibility)}</p><p className="small-note">Check the organizer's official announcement for complete, current instructions.</p></Panel>}
        </div>
        <Link className="inline-link" to="/competitions"><Icon name="arrowleft" className="w-4 h-4" />Explore more competitions</Link>
      </div>
      <aside className="detail-sidebar"><div className="registration-card">
        <span className="eyebrow">PUBLISHED COMPETITION</span><h2>Competition<br /><span className="gradient-text-hero">information</span></h2>
        <InfoRow icon="calendar" label="Competition date" value={c.date || detailDate(c.targetDate)} /><InfoRow icon="clock" label="Registration deadline" value={detailDate(c.deadline)} />
        <ParticipantCompetitionActions competition={c}/>
        {c.sourceUrl && <a className="inline-link" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">View Original Announcement<Icon name="arrowright" className="w-4 h-4" /></a>}
        {c.organizerProfileUrl && <a className="inline-link" href={c.organizerProfileUrl} target="_blank" rel="noopener noreferrer">View Organizer Profile<Icon name="arrowright" className="w-4 h-4" /></a>}
      </div><div className="sidebar-tip"><Icon name="shieldcheck" className="w-5 h-5" /><p>Read the full eligibility requirements before registering for any competition.</p></div></aside>
    </div>
  </>;
}
function JobFairsPage() { return <JobFairsDirectory />; }
function JobFairDetails({id}) { return <JobFairDetail id={id} />; }
function RankingsPage() {
  return <><PageHeader title="Let your talent" accent="do the talking." eyebrow="THE LEADERBOARD" description="Celebrating the builders, problem-solvers, and institutions raising the bar." icon="trendingup" />
    <div className="page-container podium-grid">{DATA.rankings.topTalent.slice(0, 3).map((p, i) => <article className={'podium-card podium-' + i} key={p.handle}><span className="podium-place">0{i + 1}</span><div className="podium-avatar">{p.name.split(' ').map(n => n[0]).join('')}</div><span className="eyebrow">{i === 0 ? 'LEADING THE WAY' : i === 1 ? 'RAISING THE BAR' : 'MAKING THEIR MARK'}</span><h2>{p.name}</h2><p>{p.institution}</p><strong>{p.points.toLocaleString()} <span>points</span></strong></article>)}</div>
    <RankingsSection /><div className="page-container ranking-explainer"><Panel title="Achievements behind the numbers" icon="shieldcheck"><p>These sample standings illustrate how competition achievements and institution rankings will appear. The final scoring formula and verified results will be connected in a later phase.</p></Panel></div>
  </>;
}
function NotFound() {
  return <div className="not-found page-container"><span className="gradient-text-hero">404</span><h1>This page is outside the sphere.</h1><p>The link may be incorrect, or the event is no longer available.</p><Link className="button-primary" to="/">Back to home<Icon name="arrowright" className="w-4 h-4" /></Link></div>;
}
const helpQuestions = [
  { group: 'Competitions', question: 'How do I join a competition?', answer: 'Open a competition and check its eligibility and registration deadline. Depending on the event, you can register on Talent Square or follow the registration link provided by the organizer.' },
  { group: 'Competitions', question: 'How do I submit my own competition?', answer: 'Choose Submit Competition and sign in or register as an Organizer. Enter your event details, save a private draft if needed, and submit it for staff review. After staff approval, the listing appears in Explore.' },
  { group: 'Competitions', question: 'What should I do if a deadline or event detail is incorrect?', answer: 'Check the original announcement first. Use the Competition correction topic below to prepare a report with the listing link, the incorrect detail, and the corrected information. Support delivery is not enabled in this preview.' },
  { group: 'Accounts', question: 'Why can I choose different workspace roles?', answer: 'Choose Participant, Organizer, or Recruiter when you first save your profile. The signed-out workspace preview lets you browse all three roles. Submitting a competition requires a saved Organizer profile, and staff review requires an authorized staff account.' },
  { group: 'Accounts', question: 'Can I create an account or reset my password now?', answer: 'Registration and email/password login use the Talent Square account service. Password recovery supports expiring reset links. This local setup saves messages in a private email outbox; inbox delivery needs an SMTP provider. Signup asks for your name, email, and password. You can add other details in My profile, which is private by default. Login uses an HTTP-only session cookie.' },
  { group: 'Accounts', question: 'Where are my drafts, profile changes, and saved events?', answer: 'You can edit your account profile in My workspace. Organizer drafts and submissions are linked to your account. Older browser-only competition drafts may remain in local storage; other sample profile edits, preferences, and saved events stay in this browser and do not update your account or follow you to another device.' },
  { group: 'Careers', question: 'Does signing up book an interview or apply for a job?', answer: 'No. Published job fairs support saved items and internal attendance registration through Talent Square, or links to official external registration. A registration records interest or planned attendance, not verified attendance, an interview or a job application. Job applications, recruitment and hiring remain previews.' },
  { group: 'Careers', question: 'How are rankings calculated?', answer: 'The current leaderboard uses sample data. Organizer results and admin result review can be explored locally, but they do not change public ranking points. A published scoring policy and verified results are needed before live rankings.' }
];
function HelpPage({ search }) {
  const params = new URLSearchParams(search);
  const [query, setQuery] = useState(''), [group, setGroup] = useState('All topics');
  const [values, setValues] = useState({ name: '', email: '', topic: params.get('topic') === 'listing' ? 'Competition correction' : params.get('topic') === 'privacy' ? 'Account & privacy' : 'General question', url: params.get('url') || '', message: '' });
  const [errors, setErrors] = useState({}), [draft, setDraft] = useState(''), [downloadUrl, setDownloadUrl] = useState('');
  useEffect(() => {
    if (!draft) { setDownloadUrl(''); return; }
    const url = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }));
    setDownloadUrl(url); return () => URL.revokeObjectURL(url);
  }, [draft]);
  const questions = helpQuestions.filter(q => (group === 'All topics' || q.group === group) && (q.question + ' ' + q.answer).toLowerCase().includes(query.trim().toLowerCase()));
  const field = (name, label, props = {}) => <Field name={'help-' + name} label={label} value={values[name]} error={errors['help-' + name]}
    onChange={e => { setValues(v => ({ ...v, [name]: e.target.value })); setErrors(x => ({ ...x, ['help-' + name]: '' })); setDraft(''); }} {...props} />;
  return <><PageHeader eyebrow="A LITTLE GUIDANCE GOES A LONG WAY" title="How can we" accent="help you?" description="Find a quick answer, understand how things work, or prepare a message for the Talent Square team." icon="info" />
    <div className="page-container help-layout"><div className="help-main">
      <section aria-labelledby="help-faq-heading"><h2 id="help-faq-heading" className="support-heading">Good questions. Clear answers.</h2>
        <div className="search-box"><Icon name="search" className="w-5 h-5" /><input aria-label="Search help" placeholder="Search competitions, accounts, imports…" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <div className="support-topic-pills" aria-label="Help topics">{['All topics','Competitions','Accounts','Careers'].map(g =>
          <button key={g} aria-pressed={group === g} className={group === g ? 'active' : ''} onClick={() => setGroup(g)}>{g}</button>)}</div>
        <p className="help-result-count" aria-live="polite">{questions.length} answers</p>
        <div className="faq-list">{questions.map(q => <details key={q.question}><summary>{q.question}<span aria-hidden="true">+</span></summary><p>{q.answer}</p></details>)}</div>
        {!questions.length && <EmptyState title="No matching answers yet" text="Try another phrase, or prepare a question using the form." onReset={() => { setQuery(''); setGroup('All topics'); }} />}
      </section>
      <div className="support-quick-links"><Link to="/competitions"><Icon name="trophy" className="w-5 h-5" /><div><strong>Find your next challenge</strong><span>Explore competitions →</span></div></Link><Link to="/workspace"><Icon name="layoutgrid" className="w-5 h-5" /><div><strong>Make yourself at home</strong><span>Open your workspace →</span></div></Link></div>
    </div><aside className="help-contact"><Panel title="Let's make things clearer" icon="code2"><p className="section-intro">Ask a question or report a listing. This form prepares a downloadable message; it does not send it.</p>
      <form className="page-form" noValidate onSubmit={e => {
        e.preventDefault(); const invalid = formErrors(e.currentTarget);
        if (values.message.trim().length < 20) invalid['help-message'] = 'Please describe your question in at least 20 characters.';
        if (values.topic === 'Competition correction' && !values.url.trim()) invalid['help-url'] = 'Include the listing link so it can be identified.';
        if (Object.keys(invalid).length) { setErrors(invalid); focusError(e.currentTarget, invalid); return; }
        setErrors({}); setDraft(['Talent Square support draft', 'Topic: ' + values.topic, 'Name: ' + values.name.trim(), 'Reply email: ' + values.email.trim(), values.url ? 'Related page: ' + values.url.trim() : '', '', values.message.trim(), '', 'Prepared in a frontend preview. This message has not been sent.'].filter((line,i) => line || i >= 5).join('\n'));
      }}>
        {field('name','Your name',{ autoComplete:'name',maxLength:100,placeholder:'Your name' })}
        {field('email','Reply email',{ type:'email',autoComplete:'email',placeholder:'you@example.com' })}
        {field('topic','What is it about?',{ options:['General question','Competition correction','Organizer support','Account & privacy','Career opportunities','Accessibility issue'] })}
        {field('url','Related page link',{ type:'url',required:values.topic==='Competition correction',placeholder:'https://…' })}
        {field('message','Your message',{ type:'textarea',maxLength:4000,placeholder:'Tell us what happened and what would help.',hint:'Please leave out passwords, access tokens, and sensitive documents.' })}
        <button type="submit" className="button-primary full-width">Prepare message <Icon name="arrowright" className="w-4 h-4" /></button>
        {draft && <Notice>Your message draft is ready. Nothing has been sent.{downloadUrl && <a className="inline-link" href={downloadUrl} download="talentsphere-support-draft.txt">Download your message <Icon name="arrowright" className="w-4 h-4" /></a>}</Notice>}
      </form><p className="small-note">No support inbox is connected yet. Your message stays in this page's memory unless you download it.</p>
    </Panel><div className="sidebar-tip"><Icon name="shieldcheck" className="w-5 h-5" /><p>Looking for information about your data?<br /><Link to="/privacy">Read the privacy policy →</Link></p></div></aside></div>
  </>;
}
const policyContent = {
  privacy: {
    title: 'Your privacy.', accent: 'Clearly explained.', eyebrow: 'PRIVACY POLICY', icon: 'shieldcheck',
    description: 'What the local Talent Square frontend and account backend store, and what stays on your device.',
    intro: 'This notice describes the local Talent Square site and account service. The service operator, hosting arrangements, retention periods, and account deletion process must be documented before a public launch.',
    sections: [
      { id:'preview', title:'Competition submissions and activity', paragraphs:['Talent Square stores the event details and links that organizers enter in the submission form. Staff review submissions before they appear in Explore. Internal registrations and bookmarks are saved to your account. Activity on an organizer’s external site is self-reported.'] },
      { id:'storage', title:'Information stored in your browser', paragraphs:['Sample workspace activity and preferences use browser storage. Signed-in profile details, event drafts, and submissions are saved to your account. Profiles stay private unless the owner makes them public. Email and phone sharing require separate choices.'] },
      { id:'forms', title:'Forms and passwords', paragraphs:['Registration and login send account details to the same-origin Talent Square API. The Node.js server stores passwords as hashes and uses an HTTP-only session cookie for login; the frontend does not save passwords or authentication state in localStorage. Role-specific profile fields are saved in MongoDB and are private by default. Password recovery supports expiring reset links. This local setup saves messages in a private email outbox; inbox delivery needs an SMTP provider.','This configuration is for local development. A public deployment needs HTTPS, a private production secret key, secure cookies, and deployment security settings. The Help & Contact form keeps its draft in page memory and can create a text file when you choose Download; it does not send a support message.'] },
      { id:'third-parties', title:'Third-party resources and external links', paragraphs:['The site loads fonts from Google Fonts. Google may receive technical information such as your IP address and browser details.','Opening an external organizer, registration, company, or source link takes you to another service. That service’s own privacy practices apply there. Review the destination before providing personal information.'] },
      { id:'visibility', title:'Profile visibility', paragraphs:['Saved profiles are stored in MongoDB and are private by default. Signed-in members can edit their details and choose whether to make their profile public. Email and phone sharing have separate controls in the profile.'] },
      { id:'choices', title:'Your choices and local data removal', paragraphs:['You can edit preview profiles, update preferences, remove saved events, and replace a competition draft through the workspace controls. To remove local preview data, clear this site’s storage using your browser’s site-data settings. Account deletion is not available in the local account API yet.','Clearing browser storage removes local drafts and preview changes. Your account stays in MongoDB when browser storage is cleared.'] },
      { id:'questions', title:'Questions, corrections, and future updates', paragraphs:['Use Help & Contact to prepare a privacy question or a correction request. Delivery is not connected in this preview, so preparing or downloading a message is not a submitted request.','This notice should be updated as the implementation changes. The current preview does not define the operator, jurisdiction-specific rights process, or live account-deletion workflow. Those details belong in the launch version.'] }
    ]
  },
  terms: {
    title: 'A thoughtful community.', accent: 'Shared expectations.', eyebrow: 'TERMS OF USE', icon: 'checkcircle2',
    description: 'A clear starting point for participants, organizers, recruiters, and the people behind the platform.',
    intro: 'These are draft terms for the local frontend and account backend. Service-operator details, applicable law, hosting, retention, and working contact procedures must be finalized before a public launch.',
    sections: [
      { id:'scope', title:'What Talent Square currently provides', paragraphs:['Accounts and event activity are stored by Talent Square. Organizers can submit competitions and job fairs for staff review; only published records are public. Participants can save published job fairs and register interest or attendance internally where available. External links do not confirm registration. Attendance registration is not verified attendance, an interview or a job application. Rankings, recruitment and job applications remain previews.'] },
      { id:'participation', title:'Participating responsibly', paragraphs:['Use accurate information when trying the forms. Do not use the platform to impersonate another person or organization, distribute harmful content, mislead participants, or present someone else’s work as your own.','For a real competition, check the organizer’s eligibility, deadlines, team rules, submission instructions, and terms before participating. Public listings contain organizer-provided event details approved for publication; check the original announcement for current rules and instructions.'] },
      { id:'organizers', title:'Organizer responsibilities', paragraphs:['An organizer should have authority to represent the organization and provide accurate event details. Announcements should clearly describe eligibility, dates, fees, prizes, judging, contact arrangements, and registration steps. Listings remain private until an administrator approves them in the Admin workspace.','Changes, postponements, and cancellations should be communicated clearly. A draft or pending submission is not a public listing; check My Competitions for its current review status.'] },
      { id:'recruiters', title:'Recruiter responsibilities', paragraphs:['Opportunities should accurately describe the company, role, work arrangement, required skills, and application process. Do not present a sample role, shortlist, or interview status as a real offer or hiring decision.','Handle applicant information with care and use it only for an appropriate recruitment purpose. The current recruiter workspace does not contact candidates or transfer an application to an employer.'] },
      { id:'ownership', title:'Content and attribution', paragraphs:['Only submit text, links, images, and other materials you are entitled to provide. Respect the work of participants, organizers, companies, and source publishers, and give appropriate attribution.','The current preview does not establish a live content-license agreement or transfer ownership of your work. Any permissions required for hosting, displaying, or distributing user content must be defined before those features launch.'] },
      { id:'results', title:'Results, rankings, and availability', paragraphs:['Public rankings and event statistics currently use sample data. Locally submitted or approved results do not change the public sample leaderboard. A final scoring policy and a verification process are needed before live results are published.','Dates, availability, and registration instructions can change on external sites. Check the original announcement before making travel plans, payments, or other commitments. The current preview does not process payments or guarantee a prize, interview, job, or event place.'] },
      { id:'moderation', title:'Corrections and moderation', paragraphs:['Administrators review organizer submissions in the Admin workspace. Approved competitions appear in Explore. Organizers can read the review note on a rejected submission, edit it, and resubmit it for approval.','Use Help & Contact to prepare a report with a page link and enough detail to understand the issue. Reports are not delivered to a moderation team until a support service is connected.'] },
      { id:'updates', title:'Before the live service launches', paragraphs:['The launch terms should identify the operator, an actual contact channel, account and age requirements, moderation and appeal procedures, applicable law, and responsibilities appropriate to the final service. The privacy notice should describe the live data flows.','These pages are available to review without requiring acceptance or creating an account. Changes to this draft should be dated and explained when a live service is introduced.'] }
    ]
  }
};
function PolicyPage({ kind }) {
  const policy = policyContent[kind];
  return <><PageHeader {...policy} />
    <div className="page-container policy-layout"><aside className="policy-contents"><span className="eyebrow">ON THIS PAGE</span>
      <nav aria-label="Policy sections">{policy.sections.map((s,i) => <a href={'#' + kind + '-' + s.id} key={s.id}><span>{String(i+1).padStart(2,'0')}</span>{s.title}</a>)}</nav>
      <Link to={kind === 'privacy' ? '/terms' : '/privacy'} className="inline-link">{kind === 'privacy' ? 'Terms of use' : 'Privacy policy'} →</Link>
    </aside><article className="policy-body">
      <div className="policy-intro"><div className="policy-metadata"><BadgeLabel>Frontend preview draft</BadgeLabel><span>Updated 19 October 2026</span></div><p>{policy.intro}</p></div>
      {policy.sections.map((s,i) => <section className="policy-section" key={s.id} id={kind + '-' + s.id}><span className="policy-number">{String(i+1).padStart(2,'0')}</span><div><h2>{s.title}</h2>{s.paragraphs.map(p=><p key={p}>{p}</p>)}</div></section>)}
      <div className="policy-footer"><Icon name="info" className="w-5 h-5" /><div><h2>Clear information starts with a conversation.</h2><p>Find answers or prepare a question about this preview.</p><Link className="inline-link" to={'/help' + (kind === 'privacy' ? '?topic=privacy' : '')}>Help & contact →</Link></div></div>
    </article></div>
  </>;
}
function BadgeLabel({ children }) { return <span className="policy-draft-badge">{children}</span>; }
function AccessDenied() {
  return <div className="system-state page-container"><div className="system-state-icon"><Icon name="shieldcheck" className="w-10 h-10" /></div><span className="eyebrow">ACCESS RESTRICTED</span><h1>This space needs the right access.</h1><p>In the live service, this view will appear when an account does not have permission for a protected area. This is a frontend state preview; account permissions are not connected yet.</p><div className="form-actions"><Link className="button-primary" to="/login">Go to login</Link><Link className="button-secondary" to="/workspace">Workspace preview</Link></div><Link className="inline-link" to="/help">Need a hand? Visit Help →</Link></div>;
}
function LoadingState() {
  return <div className="system-state page-container"><div className="loading-ring" aria-hidden="true" /><div role="status" aria-live="polite"><span className="eyebrow">LOADING PREVIEW</span><h1>Getting your sphere ready.</h1><p>This reusable state shows how content will appear while a live service is loading.</p></div><div className="loading-skeletons" aria-hidden="true">{[1,2,3].map(i=><div key={i}><span/><span/><span/></div>)}</div><Link className="button-secondary" to="/">Return to home</Link></div>;
}
function PublicProfilePage({profileId}) {
  const [state,setState]=useState({status:'loading'});
  useEffect(()=>{let active=true;requestApi('/profiles/'+profileId+'/').then(data=>{if(active)setState({status:'ready',data});}).catch(()=>{if(active)setState({status:'unavailable'});});return()=>{active=false;};},[profileId]);
  if(state.status==='loading')return <div className="page-container"><Panel title="Loading profile"><p>Getting this profile…</p></Panel></div>;
  if(state.status!=='ready')return <div className="page-container"><EmptyState title="Profile unavailable" text="This profile is private or no longer available."/></div>;
  const {data}=state,p=data.profile||{};
  const imageUrl=value=>value?value:'';
  const labels={full_name:'Name',current_status:'Current status',institution_name:'Institution',department:'Department',graduation_year:'Graduation year',bio:'About',skills:'Skills',education_info:'Education',work_experience:'Experience',achievements:'Competition achievements (self-reported)',codeforces_handle:'Codeforces handle',atcoder_handle:'AtCoder handle',organization_name:'Organization',organizer_type:'Organizer type',contact_name:'Contact person',description:'About the organization',club_organization_name:'Club',recruiter_name:'Recruiter',company_name:'Company',recruiter_designation:'Job title',company_description:'About the company',hiring_interests:'Hiring interests',email:'Contact email',contact_phone:'Contact phone',github_url:'GitHub',linkedin_url:'LinkedIn',portfolio_url:'Portfolio',website_url:'Website',company_website:'Company website'};
  return <div className="page-container public-profile-page"><div className="profile-preview-card"><div className="profile-monogram">{p.photo_url?<img src={imageUrl(p.photo_url)} alt={data.role==='organizer'?'Organization logo':'Profile photo'}/>:data.display_name.split(/\s+/).slice(0,2).map(x=>x[0]).join('')}</div><div><span className="eyebrow">{data.role} PROFILE</span><h1>{data.display_name}</h1><p>{p.company_name||p.institution_name||'Talent Square community'}</p></div>{p.company_logo_url&&<img className="public-company-logo" src={imageUrl(p.company_logo_url)} alt="Company logo"/>}</div>
    <Panel title="Profile details" icon="user"><dl className="public-profile-fields">{Object.entries(labels).filter(([key])=>p[key]!==undefined&&p[key]!==''&&p[key]!==null&&(!Array.isArray(p[key])||p[key].length)).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{key.endsWith('_url')||key==='company_website'?<a className="inline-link" href={p[key]} target="_blank" rel="noopener noreferrer">{p[key]} ↗</a>:Array.isArray(p[key])?p[key].join(', '):String(p[key])}</dd></div>)}</dl></Panel>
    {!!data.competitions?.length&&<Panel title="Published competitions" icon="trophy">{data.competitions.map(c=><p key={c.id}><Link className="inline-link" to={'/competitions/'+c.id}>{c.title} →</Link></p>)}</Panel>}
  </div>;
}

export function App() {
  const [location, setLocation] = useState(() => ({ path: window.location.pathname.replace(/\/$/, '') || '/', search: window.location.search }));
  const [navigationAccount, setNavigationAccount] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const isAuthenticated = navigationAccount?.authenticated === true;
  const canAccessAdmin = isAuthenticated && navigationAccount.is_staff;
  useEffect(() => {
    const update = () => setLocation({ path: window.location.pathname.replace(/\/$/, '') || '/', search: window.location.search });
    window.addEventListener('popstate', update); return () => window.removeEventListener('popstate', update);
  }, []);
  useEffect(() => {
    let controller;
    function checkAccount(event) {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      if (event?.type === 'talent-account-change') setNavigationAccount(null);
      requestApi('/auth/me/', { signal }).then(account => {
        if (!signal.aborted) setNavigationAccount(account.authenticated === true ? account : null);
      }, error => {
        if (!signal.aborted && error.status === 401) setNavigationAccount(null);
      });
    }
    checkAccount();
    window.addEventListener('talent-account-change', checkAccount);
    window.addEventListener('focus', checkAccount);
    return () => {
      controller.abort();
      window.removeEventListener('talent-account-change', checkAccount);
      window.removeEventListener('focus', checkAccount);
    };
  }, []);
  const { path, search } = location;
  const competition = null;
  const fair = path.startsWith('/job-fairs/') ? {title:'Job fair'} : null;
  useEffect(() => {
    document.title = (path === '/login' && ['recovery','reset'].includes(new URLSearchParams(search).get('view')) ? 'Password recovery' :
      (path.startsWith('/profiles/')?'Community profile':titles[path]) || competition?.title || fair?.title || 'Page not found') + ' · Talent Square';
    window.scrollTo(0, 0);
    (document.getElementById('main-content') || document.getElementById('admin-content'))?.focus({ preventScroll: true });
  }, [path, search]);
  function openAuth(view) {
    const currentView = new URLSearchParams(search).get('view');
    if (view === 'login' && path === '/login' && !['recovery', 'reset'].includes(currentView)) {
      const email = document.getElementById('field-email');
      if (email) {
        email.scrollIntoView({ block: 'center' });
        email.focus({ preventScroll: true });
        return;
      }
    }
    navigate(authPath(view));
  }
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError('');
    try {
      await requestApi('/auth/logout/', { method: 'POST', body: {} });
      navigate('/login');
    } catch (error) {
      setSignOutError(error.message || 'Could not log out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }
  const callbacks = { onOpenAuth: openAuth, onOpenSubmit: () => navigate(SUBMIT_PATH), onNavigateSection: section => navigate(sectionPaths[section] || '/') };
  const selectContest = c => navigate('/competitions/' + c.id);
  let page;
  if (path === '/') page = <HeroSection {...callbacks} />;
  else if (path === '/login' && new URLSearchParams(search).get('view') === 'reset') page = <ResetPasswordPage key={search} search={search}/>;
  else if (['/login','/signup','/forgot-password'].includes(path)) page = <AuthPage key={path + search} mode={path === '/login' && new URLSearchParams(search).get('view') === 'recovery' ? 'forgot-password' : path.slice(1)} search={search} />;
  else if (path === '/competitions') page = <ExploreCompetitionsPage onSelectContest={selectContest} onOpenSubmit={callbacks.onOpenSubmit} />;
  else if (path.startsWith('/competitions/')) page = <CompetitionDetails key={path} competitionId={path.split('/').filter(Boolean).pop()} />;
  else if (path === '/job-fairs') page = <JobFairsPage />;
  else if (path.startsWith('/job-fairs/')) page = <JobFairDetails key={path} id={path.split('/').filter(Boolean)[1]} />;
  else if (path === '/rankings') page = <RankingsPage />;
  else if (/^\/profiles\/\d+$/.test(path)) page = <PublicProfilePage key={path} profileId={path.split('/').pop()}/>;
  else if (path === '/workspace') page = <WorkspacePage search={search} canAccessAdmin={canAccessAdmin} />;
  else if (path === '/admin') return <AdminConsole search={search} isAuthenticated={isAuthenticated}
    onSignOut={signOut} signingOut={signingOut} signOutError={signOutError} />;
  else if (path === '/help') page = <HelpPage key={search} search={search} />;
  else if (path === '/privacy' || path === '/terms') page = <PolicyPage key={path} kind={path.slice(1)} />;
  else if (path === '/preview/access-denied') page = <AccessDenied />;
  else if (path === '/preview/loading') page = <LoadingState />;
  else if (path === '/organizer/competitions/new') page = <WorkspacePage search="?role=organizer&tab=create" canAccessAdmin={canAccessAdmin} />;
  else page = <NotFound />;
  return <><a className="skip-link" href="#main-content">Skip to content</a><Navbar key={path} currentPath={path} isAuthenticated={isAuthenticated} canAccessAdmin={canAccessAdmin} onSignOut={signOut} signingOut={signingOut} signOutError={signOutError} Link={Link} {...callbacks} />
    <main id="main-content" tabIndex={-1}>{page}</main><Footer canAccessAdmin={canAccessAdmin} Link={Link} {...callbacks} /></>;
}
