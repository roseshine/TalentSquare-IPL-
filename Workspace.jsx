import { useEffect, useState } from 'react';

import DATA from './data.js';
import * as JobFairs from './JobFairs.jsx';
import { requestApi } from './api.js';
import { Icon } from './Icon.jsx';
import { Link, navigate, readStored } from './navigation.jsx';
import { EmptyState, Field, Notice, Panel, focusError, formErrors } from './components.jsx';
import { SubmitCompetitionPage } from './CompetitionSubmission.jsx';
import { Notifications } from './Notifications.jsx';

const STORE_KEY = 'talentsphere-workspaces-v1';
const seed = {
  profile: { name: 'Sarah Khan', headline: 'Developer, problem-solver & lifelong learner', institution: 'University of Dhaka',
    bio: 'Building useful products and exploring distributed systems. Looking for my next team challenge.', skills: 'React, Python, problem solving', github: 'https://github.com/example', linkedin: 'https://linkedin.com/in/example' },
  organizer: { name: 'Campus Builders Club', website: 'https://example.com', institution: 'University of Dhaka', bio: 'A student-led community connecting ambitious builders through practical challenges.' },
  company: { name: 'Northstar Labs', website: 'https://example.com', location: 'Dhaka · Hybrid', bio: 'A product team building accessible tools for education and community collaboration.' },
  settings: { reminders: true, opportunities: true, publicProfile: false },
  registrations: [
    { id: 'r1', competitionId: 'cyber-uiux-design-challenge-2026', team: 'Pixel Pioneers', status: 'Preparing submission', submission: '' },
    { id: 'r2', competitionId: 'cloud-native-devops-battle-2026', team: 'Individual', status: 'Registered', submission: '' }
  ],
  events: [
    { id: 'e1', title: 'Campus Innovation Sprint', category: 'Hackathon', date: '2026-11-21', status: 'Published', registrations: 48, description: 'Build a useful solution to a real campus problem in a collaborative weekend sprint.' },
    { id: 'e2', title: 'Design for Everyone', category: 'Design challenge', date: '2026-12-05', status: 'Under review', registrations: 0, description: 'Design an inclusive student service that works for people with different access needs.' }
  ],
  participants: [
    { id: 'p1', name: 'Sarah Khan', team: 'Pixel Pioneers', event: 'Campus Innovation Sprint', status: 'Confirmed', score: '' },
    { id: 'p2', name: 'Arifur Rahman', team: 'Code Collective', event: 'Campus Innovation Sprint', status: 'Confirmed', score: '' },
    { id: 'p3', name: 'Priya Sundaram', team: 'Neural Spark', event: 'Campus Innovation Sprint', status: 'Pending', score: '' }
  ],
  jobs: [
    { id: 'j1', title: 'Frontend Engineering Intern', type: 'Internship', location: 'Dhaka · Hybrid', status: 'Open', description: 'Build thoughtful, accessible React interfaces alongside a small product team.', skills: 'React, JavaScript, CSS' },
    { id: 'j2', title: 'Junior Product Designer', type: 'Full-time', location: 'Remote', status: 'Draft', description: 'Turn research into clear interfaces and help improve our design system.', skills: 'Figma, prototyping, accessibility' }
  ],
  applications: [
    { id: 'a1', name: 'Sarah Khan', jobId: 'j1', skills: 'React, TypeScript, CSS', status: 'Applied' },
    { id: 'a2', name: 'Devon Chen', jobId: 'j1', skills: 'React, Node.js, product development', status: 'Shortlisted' },
    { id: 'a3', name: 'Mateo Silva', jobId: 'j2', skills: 'Figma, design systems, accessibility', status: 'Applied' }
  ],
  shortlisted: [],
  users: [
    { id: 'u1', name: 'Sarah Khan', role: 'Participant', status: 'Active' },
    { id: 'u2', name: 'Campus Builders Club', role: 'Organizer', status: 'Active' },
    { id: 'u3', name: 'Northstar Labs', role: 'Recruiter', status: 'Active' }
  ],
  results: []
};
function loadStore() {
  const stored = readStored(STORE_KEY, {});
  const value = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return Object.fromEntries(Object.entries(seed).map(([key, fallback]) => [key,
    Array.isArray(fallback) ? (Array.isArray(value[key]) ? value[key] : fallback) :
      { ...fallback, ...(value[key] && typeof value[key] === 'object' && !Array.isArray(value[key]) ? value[key] : {}) }]));
}
function useDemoStore() {
  const [db, setDb] = useState(loadStore), [error, setError] = useState('');
  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); setError(''); }
    catch { setError('Changes work for this visit, but your browser could not save them.'); }
  }, [db]);
  return [db, setDb, error];
}
const uid = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const stamp = () => new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const route = (role, tab = 'overview') => '/workspace?role=' + role + '&tab=' + tab;
const adminRoute = (tab = 'overview') => '/admin?tab=' + tab;
const menus = {
  participant: [['overview','Overview','layoutgrid'],['competitions','My competitions','trophy'],['applications','Applications','briefcase'],['saved','Saved events','sparkles'],['profile','My profile','user'],['notifications','Notifications','clock'],['settings','Settings','shieldcheck']],
  organizer: [['overview','Overview','layoutgrid'],['competitions','My competitions','trophy'],['create','Create competition','rocket'],['participants','Participants','users'],['results','Results','trendingup'],['profile','Organization','building2'],['notifications','Notifications','clock'],['settings','Settings','shieldcheck']],
  recruiter: [['overview','Overview','layoutgrid'],['opportunities','Opportunities','briefcase'],['applicants','Applicants','users'],['talent','Find talent','search'],['profile','Company profile','building2'],['notifications','Notifications','clock'],['settings','Settings','shieldcheck']]
};
menus.participant.push(['fairs','My job fairs','briefcase']);
const adminMenu = [['overview','Overview','layoutgrid'],['approvals','Approvals','checkcircle2'],['users','People & roles','users'],['rankings','Results & rankings','trendingup'],['fairs','Job fairs','briefcase']];
const descriptions = {
  overview: 'A clear view of what matters, and an easy path to your next step.',
  competitions: 'Keep your challenges, teams, and event details in one place.',
  applications: 'Follow your opportunities from your first application to the next conversation.',
  saved: 'A little inspiration for later. Your saved competitions and fairs live here.',
  create: 'Enter your event details and submit your competition for staff review.',
  participants: 'Meet the people bringing your competition to life.',
  results: 'Review submissions and prepare clear, transparent results.',
  opportunities: 'Create opportunities that connect your team with promising talent.',
  applicants: 'Review applications and organize the next steps.',
  talent: 'Find people whose skills and ambitions fit your team.',
  profile: 'Tell the community who you are and what you are building.',
  notifications: 'See updates on event submissions and registrations.',
  settings: 'Make your Talent Square experience work for you.',
  approvals: 'Review community submissions before they reach the platform.',
  users: 'Explore account roles and preview account moderation.',
  rankings: 'Review submitted results before they contribute to standings.',
  fairs: 'Keep the career events directory useful and up to date.'
};
function Badge({ children }) {
  const tone = /approved|active|published|listed|confirmed|completed|shortlisted|open|checked|submitted/i.test(String(children)) ? 'good' :
    /reject|paused|blocked|authorization|withdrawn|closed|merged/i.test(String(children)) ? 'muted' : 'waiting';
  return <span className={'work-badge ' + tone}>{children}</span>;
}
function Stat({ label, value, icon, detail }) {
  return <article className="work-stat"><span className="stat-icon"><Icon name={icon} className="w-5 h-5" /></span><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}
function Stats({ items }) { return <div className="work-stats">{items.map(i => <Stat key={i.label} {...i} />)}</div>; }
function Shell({ admin = false, live = false, role, tab, menu, heading, onRoleChange, authenticated = false, allowRolePreview = false, canAccessAdmin = false, children }) {
  const base = admin ? adminRoute : t => route(role, t);
  return <div className={'work-page ' + (admin ? 'admin-page' : '')}>
    <div className="page-container"><div className="work-breadcrumb"><Link to="/">Home</Link><span>/</span><span>{admin ? 'Admin workspace' : 'My workspace'}</span></div>
      <div className="work-layout"><aside className="work-sidebar">
        <Link className="workspace-brand" to={base('overview')}><span className="workspace-symbol"><Icon name={admin ? 'shieldcheck' : 'layoutgrid'} className="w-5 h-5" /></span><div><strong>{admin ? 'Platform studio' : 'Your sphere'}</strong><small>{admin ? 'ADMIN WORKSPACE' : 'MY WORKSPACE'}</small></div></Link>
        {!admin && allowRolePreview && <label className="role-preview-label">Preview role<select aria-label="Preview role" value={role} onChange={e => onRoleChange(e.target.value)} className="form-input">
          <option value="participant">Participant</option><option value="organizer">Organizer</option><option value="recruiter">Recruiter</option>
        </select></label>}
        <nav aria-label={admin ? 'Admin sections' : 'Workspace sections'} className="workspace-nav">{menu.map(([id,label,icon]) =>
          <Link key={id} to={base(id)} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined}><Icon name={icon} className="w-4 h-4" />{label}<span aria-hidden="true">›</span></Link>)}</nav>
        <div className="workspace-sidebar-note"><Icon name="sparkles" className="w-5 h-5" /><strong>Room to grow.</strong><p>One community. Every next chapter.</p><Link to={admin ? route('participant') : '/competitions'}>{admin ? 'View member workspace' : 'Discover a challenge'} →</Link></div>
        {admin && <Link className="work-switch" to={route('organizer')}>Organizer preview →</Link>}
        {!admin && canAccessAdmin && <Link className="work-switch" to="/admin">Admin workspace →</Link>}
      </aside><div className="workspace-content">
        <div className="workspace-topline"><span className="eyebrow">{admin ? 'BEHIND THE COMMUNITY' : role.toUpperCase() + ' SPACE'}</span><span className="work-preview-pill">{live ? 'Connected to Talent Square' : authenticated ? 'Talent Square account' : 'Frontend preview'}</span></div>
        <header className="workspace-heading"><h1>{heading}</h1><p>{descriptions[tab]}</p></header>
        <div className="workspace-preview-note"><Icon name="info" className="w-4 h-4" /><span>{live ? 'A staff account with review permissions is required to publish events.' : admin ? 'This section uses sample data stored in this browser.' : authenticated ? 'Event activity and notifications are saved to your account. Applications and results are previews.' : 'Signed-out demonstration: activity and saved events stay in this browser and are not account records.'}</span></div>
        {children}
      </div></div>
    </div>
  </div>;
}
function Toolbar({ query, onQuery, placeholder, children }) {
  return <div className="work-toolbar"><div className="search-box"><Icon name="search" className="w-4 h-4" /><input aria-label={placeholder} placeholder={placeholder} value={query} onChange={e => onQuery(e.target.value)} /></div>{children}</div>;
}
function ListItem({ title, subtitle, badge, children, actions }) {
  return <article className="work-list-item"><div className="work-item-head"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{badge && <Badge>{badge}</Badge>}</div>{children}{actions && <div className="work-item-actions">{actions}</div>}</article>;
}
function DemoForm({ title, fields, initial, onSave, button = 'Save changes', children }) {
  const [values, setValues] = useState(initial || {}), [errors,setErrors] = useState({});
  return <Panel title={title} icon="code2"><form noValidate className="page-form" onSubmit={e => {
    e.preventDefault(); const invalid = formErrors(e.currentTarget);
    if (Object.keys(invalid).length) { setErrors(invalid); focusError(e.currentTarget, invalid); return; }
    onSave(Object.fromEntries(Object.entries(values).map(([k,v]) => [k,typeof v === 'string' ? v.trim() : v])));
  }}><div className="form-grid">{fields.map(f => <div key={f.name} className={f.type === 'textarea' ? 'wide-field' : ''}><Field {...f}
    value={values[f.name] || ''} error={errors[f.name]} onChange={e => { setValues(v => ({...v,[f.name]:e.target.value})); setErrors(x => ({...x,[f.name]:''})); }} /></div>)}</div>
    {children}<div className="form-actions"><span className="field-hint">Saved in this browser only.</span><button className="button-primary" type="submit">{button}<Icon name="checkcircle2" className="w-4 h-4" /></button></div>
  </form></Panel>;
}
function Settings({ db, setDb, notify, requestApi, navigate, accountState, account, setAccountState }) {
  const accountStatus = accountState.status === 'loading' ? 'Checking the Talent Square account session…' :
    accountState.status === 'error' ? 'The account service is unavailable. Try again when Talent Square is running.' :
      'You are viewing a local workspace preview without a signed-in account.';
  const [loggingOut, setLoggingOut] = useState(false);
  async function signOut() {
    setLoggingOut(true);
    try {
      await requestApi('/auth/logout/', { method: 'POST', body: {} });
      setAccountState({status:'signed-out',account:null});
      navigate('/login');
    } catch (error) {
      notify(error.message || 'Could not end the account session.', true);
    } finally { setLoggingOut(false); }
  }
  return <><Panel title="Your preferences" icon="shieldcheck">{[
    ['reminders','Competition reminder preference','Saved on this device. Scheduled reminders are unavailable.'],
    ['opportunities','Career opportunities','Include opportunities relevant to your interests.'],
    ['publicProfile','Public participant profile','Choose whether your profile should be discoverable when accounts go live.']
  ].map(([key,label,desc]) => <label className="setting-row" key={key}><div><strong>{label}</strong><p>{desc}</p></div>
    <input type="checkbox" role="switch" checked={!!db.settings[key]} onChange={e=>{const checked=e.target.checked;setDb(d=>({...d,settings:{...d.settings,[key]:checked}}));notify('Preference saved on this device.');}} /></label>)}</Panel>
    <Panel title="Account security" icon="shieldcheck"><p>{account ? `${account.display_name} · ${account.email} · ${account.role}` : accountStatus}</p>
      {account && <p><strong>Signed in to Talent Square.</strong></p>}
      <p>Login sessions are managed by Talent Square. Password recovery uses an expiring reset link. Local messages are saved privately until an email provider is configured.</p>
      {account ? <button type="button" className="button-secondary" disabled={loggingOut} onClick={signOut}>{loggingOut ? 'Signing out…' : 'Log out'}</button> : <Link className="inline-link" to="/login">Go to login</Link>}
      <Link className="inline-link" to="/login?view=recovery">Password recovery</Link></Panel></>;
}
function ProfileDetails({ fields }) {
  const displayValue = value => Array.isArray(value) ? (value.length ? value.join(', ') : 'Not provided') :
    value === true ? 'Public' : value === false ? 'Private' : value == null || value === '' ? 'Not provided' : String(value);
  return <Panel title="Saved account profile" icon="user"><dl className="profile-account-details">
    {fields.map(([label, value]) => <div className="profile-account-detail" key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>)}
  </dl></Panel>;
}
const participantStatuses = [
  'University Student', 'College Student', 'School Student', 'Working Professional',
  'Unemployed / Not Currently Studying'
];
const participantAvailability = [
  {value:'Jobs',label:'Available for Jobs'},
  {value:'Internships',label:'Available for Internships'},
  {value:'Freelance',label:'Available for Freelance Work'},
  {value:'Not Currently Available',label:'Not Currently Available'}
];
const organizerTypes = [
  'University', 'College', 'School', 'Company / Corporate Organization',
  'Community Organization', 'Individual Organizer'
];
const profileMediaUrl = value => value || '';
function ProfileImageEditor({kind,label,account,onSaved}) {
  const [file,setFile]=useState(null),[preview,setPreview]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const current=account.profile?.[kind+'_url'];
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  async function save(remove=false){setBusy(true);setError('');try{const form=new FormData();if(!remove)form.append('image',file);const updated=await requestApi('/auth/profile/images/'+kind+'/',{method:remove?'DELETE':'POST',body:remove?{}:form});onSaved(updated);setFile(null);}catch(e){setError(e.data?.image?.join?.(' ')||e.data?.detail||e.message);}finally{setBusy(false);}}
  return <div className="profile-image-editor"><h3>{label}</h3><div className="profile-image-preview">{preview||current?<img src={preview||profileMediaUrl(current)} alt={label+' preview'}/>:<span>Optional</span>}</div>
    <label className="work-label">Choose {label.toLowerCase()}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{setError('');const next=e.target.files?.[0];if(next&&next.size>5*1024*1024){setError('Choose an image smaller than 5 MB.');setFile(null);}else setFile(next||null);}}/></label>
    <p className="small-note">JPEG, PNG or WebP, up to 5 MB. Images are resized and metadata is removed. Public visibility follows your profile setting.</p>
    {error&&<Notice error>{error}</Notice>}<div className="form-actions"><button className="button-secondary" disabled={!file||busy} onClick={()=>save(false)}>{busy?'Saving…':current?'Replace image':'Upload image'}</button>{current&&<button className="work-text-button" disabled={busy} onClick={()=>save(true)}>Remove {label.toLowerCase()}</button>}</div>
  </div>;
}
function ProfileImages({role,account,onSaved}) {return <Panel title="Photos and logos" icon="user"><div className="profile-image-grid"><ProfileImageEditor kind="photo" label={role==='organizer'?'Organization logo':'Profile photo'} account={account} onSaved={onSaved}/>{role==='recruiter'&&<ProfileImageEditor kind="company_logo" label="Company logo" account={account} onSaved={onSaved}/>}</div></Panel>;}

function ProfileEditForm({ role, account, requestApi, onCancel, onSaved }) {
  const profile = account.profile || {};
  const [values,setValues] = useState(() => ({ bio: profile.bio || '', ...(role === 'participant' ? {
    is_public: !!profile.is_public, show_email: !!profile.show_email, show_phone: !!profile.show_phone, contact_phone: profile.contact_phone || '',
    full_name: profile.full_name || account.display_name || '',
    current_status: profile.current_status || '',
    institution_name: profile.institution_name || '',
    department: profile.department || '', graduation_year: profile.graduation_year ?? '',
    codeforces_handle: profile.codeforces_handle || '', atcoder_handle: profile.atcoder_handle || '',
    achievements: profile.achievements || '', portfolio_url: profile.portfolio_url || '',
    education_info: profile.education_info || '', work_experience: profile.work_experience || '',
    skills: Array.isArray(profile.skills) ? profile.skills.join(', ') : '',
    github_url: profile.github_url || '',
    linkedin_url: profile.linkedin_url || '',
    availability_preferences: Array.isArray(profile.availability_preferences) ? profile.availability_preferences : []
  } : role === 'organizer' ? {
    is_public: !!profile.is_public, show_email: !!profile.show_email, show_phone: !!profile.show_phone, contact_phone: profile.contact_phone || '',
    contact_name: profile.contact_name || (account.profile_setup_pending ? account.display_name : ''),
    organization_name: profile.organization_name || '',
    organizer_type: profile.organizer_type || '',
    is_affiliated: profile.is_affiliated ? 'true' : 'false',
    institution_name: profile.institution_name || '',
    department: profile.department || '',
    club_organization_name: profile.club_organization_name || '',
    description: profile.description || '',
    website_url: profile.website_url || ''
  } : {
    is_public: !!profile.is_public, show_email: !!profile.show_email, show_phone: !!profile.show_phone, contact_phone: profile.contact_phone || '',
    linkedin_url: profile.linkedin_url || '', hiring_interests: (profile.hiring_interests || []).join(', '),
    recruiter_name: profile.recruiter_name || account.display_name || '',
    company_name: profile.company_name || '',
    company_website: profile.company_website || '',
    company_description: profile.company_description || '',
    recruiter_designation: profile.recruiter_designation || ''
  }) }));
  const [errors,setErrors] = useState({}),[formError,setFormError] = useState(''),[saving,setSaving] = useState(false);
  const change = (name,value) => {
    setValues(current => ({...current,[name]:value,...(name === 'current_status' && value === 'Unemployed / Not Currently Studying' ? {institution_name:''} : {})}));
    setErrors(current => ({...current,[name]:undefined,...(name === 'current_status' ? {institution_name:undefined} : {})}));
    setFormError('');
  };
  const errorText = value => Array.isArray(value) ? value.join(' ') : value == null ? '' : String(value);
  const fieldError = name => errorText(errors[name]);
  const renderField = (field) => <div key={field.name} className={field.type === 'textarea' ? 'wide-field' : ''}>
    <Field {...field} value={values[field.name] ?? ''} error={fieldError(field.name)} disabled={saving}
      onChange={event => change(field.name,event.target.value)} />
  </div>;
  const status = values.current_status;
  const institutionLabel = status === 'University Student' ? 'University name' :
    status === 'College Student' ? 'College name' : status === 'School Student' ? 'School name' : 'Workplace name';
  const affiliated = values.is_affiliated === 'true';
  const toggleAvailability = (choice,checked) => {
    const current = values.availability_preferences || [];
    let next;
    if (choice === 'Not Currently Available') next = checked ? [choice] : [];
    else {
      next = current.filter(item => item !== 'Not Currently Available');
      next = checked ? [...next.filter(item => item !== choice),choice] : next.filter(item => item !== choice);
    }
    change('availability_preferences',next);
  };
  const payload = () => role === 'participant' ? {
    full_name: values.full_name,
    current_status: values.current_status,
    institution_name: values.institution_name,
    department: values.department, graduation_year: values.graduation_year === '' ? null : Number(values.graduation_year),
    codeforces_handle: values.codeforces_handle, atcoder_handle: values.atcoder_handle, achievements: values.achievements,
    portfolio_url: values.portfolio_url, education_info: values.education_info, work_experience: values.work_experience,
    skills: String(values.skills || '').split(',').map(skill => skill.trim()).filter(Boolean),
    github_url: values.github_url,
    linkedin_url: values.linkedin_url,
    availability_preferences: values.availability_preferences
  } : role === 'organizer' ? {
    contact_name: values.contact_name,
    organization_name: values.organization_name,
    organizer_type: values.organizer_type,
    is_affiliated: affiliated,
    ...(affiliated ? {institution_name:values.institution_name} : {}),
    department: values.department,
    club_organization_name: values.club_organization_name,
    description: values.description,
    website_url: values.website_url
  } : {
    linkedin_url: values.linkedin_url, hiring_interests: values.hiring_interests.split(',').map(x=>x.trim()).filter(Boolean),
    recruiter_name: values.recruiter_name,
    company_name: values.company_name,
    company_website: values.company_website,
    company_description: values.company_description,
    recruiter_designation: values.recruiter_designation
  };
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setErrors({});
    setFormError('');
    const invalid = formErrors(event.currentTarget);
    if (Object.keys(invalid).length) {
      setErrors(invalid);
      focusError(event.currentTarget,invalid);
      return;
    }
    setSaving(true);
    try {
      const updated = await requestApi('/auth/profile/',{method:account.profile?'PATCH':'POST',body:{...payload(),
        ...(account.profile_setup_pending ? {role} : {}), bio:values.bio,
        is_public:values.is_public,show_email:values.show_email,show_phone:values.show_phone,contact_phone:values.contact_phone}});
      if (!updated?.authenticated || updated.id !== account.id || updated.role !== role || !updated.profile) {
        throw new Error('The account service did not confirm the saved profile.');
      }
      onSaved(updated);
    } catch (error) {
      if (!account.profile && error.status === 405) {
        setFormError('Check that Talent Square is running and try saving your profile again.');
        return;
      }
      const data = error.data || {};
      const fieldErrors = {...data};
      delete fieldErrors.detail;
      delete fieldErrors.non_field_errors;
      setErrors(fieldErrors);
      const summary = errorText(data.non_field_errors || data.detail);
      setFormError(summary || (Object.keys(fieldErrors).length ? 'Review the highlighted fields and try again.' : error.message || 'The profile could not be saved.'));
    } finally {
      setSaving(false);
    }
  }
  let fields;
  if (role === 'participant') {
    fields = [
      {name:'full_name',label:'Full name',required:true,maxLength:150},
      {name:'current_status',label:'Current status',options:participantStatuses,required:false},
      ...(status !== 'Unemployed / Not Currently Studying' ? [
        {name:'institution_name',label:status ? institutionLabel : 'Institution or workplace',required:Boolean(status),maxLength:200}
      ] : []),
      {name:'department',label:'Department',required:false,maxLength:150},
      {name:'graduation_year',label:'Graduation year',type:'number',required:false,min:1900,max:2100},
      {name:'codeforces_handle',label:'Codeforces handle',required:false,maxLength:24},
      {name:'atcoder_handle',label:'AtCoder handle',required:false,maxLength:32},
      {name:'portfolio_url',label:'Portfolio URL',type:'url',required:false,maxLength:200},
      {name:'education_info',label:'Education',type:'textarea',required:false,maxLength:5000},
      {name:'work_experience',label:'Work experience',type:'textarea',required:false,maxLength:5000},
      {name:'achievements',label:'Competition achievements (self-reported)',type:'textarea',required:false,maxLength:5000},
      {name:'skills',label:'Skills',required:false,placeholder:'Separate skills with commas'},
      {name:'github_url',label:'GitHub profile URL',type:'url',required:false,maxLength:200,placeholder:'https://github.com/you'},
      {name:'linkedin_url',label:'LinkedIn profile URL',type:'url',required:false,maxLength:200,placeholder:'https://linkedin.com/in/you'}
    ];
  } else if (role === 'organizer') {
    fields = [
      {name:'contact_name',label:'Contact person',required:false,maxLength:150},
      {name:'organization_name',label:'Organization / club name',required:true,maxLength:200},
      {name:'organizer_type',label:'Organizer type',options:organizerTypes,required:true},
      {name:'is_affiliated',label:'Institution affiliation',options:[{value:'true',label:'Affiliated with an institution'},{value:'false',label:'Independent / corporate organizer'}],required:true},
      ...(affiliated ? [{name:'institution_name',label:'Institution name',required:true,maxLength:200}] : []),
      {name:'department',label:'Department',required:false,maxLength:150},
      {name:'club_organization_name',label:'Club name',required:false,maxLength:200},
      {name:'website_url',label:'Website URL',type:'url',required:false,maxLength:200,placeholder:'https://example.com'},
      {name:'description',label:'Organization description',type:'textarea',required:false,maxLength:5000}
    ];
  } else {
    fields = [
      {name:'recruiter_name',label:'Recruiter name',required:true,maxLength:150},
      {name:'company_name',label:'Company name',required:true,maxLength:200},
      {name:'hiring_interests',label:'Hiring interests',required:false,placeholder:'Frontend, Python, internships — separate with commas'},
      {name:'linkedin_url',label:'LinkedIn profile URL',type:'url',required:false,maxLength:200},
      {name:'recruiter_designation',label:'Recruiter designation',required:false,maxLength:150},
      {name:'company_website',label:'Company website',type:'url',required:false,maxLength:200,placeholder:'https://example.com'},
      {name:'company_description',label:'Company description',type:'textarea',required:false,maxLength:5000}
    ];
  }
  return <Panel title={account.profile ? 'Edit ' + role + ' profile' : 'Set up your ' + role + ' profile'} icon="user">
    <form className="page-form" noValidate onSubmit={submit}>
      <div className="form-grid">{fields.map(renderField)}</div>
      {renderField({name:'bio',label:'Bio',type:'textarea',required:false,maxLength:5000})}
      {role === 'participant' && <fieldset className="profile-availability-group" aria-describedby={fieldError('availability_preferences') ? 'availability-error' : undefined}>
        <legend>Opportunity availability</legend>
        {participantAvailability.map(option => <label key={option.value}>
          <input type="checkbox" name="availability_preferences" checked={(values.availability_preferences || []).includes(option.value)} disabled={saving}
            onChange={event => toggleAvailability(option.value,event.target.checked)} />{option.label}
        </label>)}
        {fieldError('availability_preferences') && <p className="field-error" id="availability-error">{fieldError('availability_preferences')}</p>}
      </fieldset>}
      <fieldset className="profile-availability-group profile-privacy"><legend>Profile and contact privacy</legend>
        <p className="small-note">Making your profile public shares the details and images above. Your login email and contact phone stay hidden unless you choose to share them separately. Achievements are self-reported.</p>
        <label><input type="checkbox" checked={values.is_public} disabled={saving} onChange={e=>change('is_public',e.target.checked)}/>Make my profile public</label>
        <label><input type="checkbox" checked={values.show_email} disabled={saving} onChange={e=>change('show_email',e.target.checked)}/>Show my email on my public profile</label>
        <Field name="contact_phone" label="Contact phone (optional)" type="tel" required={false} maxLength={40} value={values.contact_phone} disabled={saving} error={fieldError('contact_phone')} onChange={e=>change('contact_phone',e.target.value)}/>
        <label><input type="checkbox" checked={values.show_phone} disabled={saving} onChange={e=>change('show_phone',e.target.checked)}/>Show my contact phone on my public profile</label>
      </fieldset>
      {formError && <Notice error>{formError}</Notice>}
      <div className="form-actions"><button type="button" className="button-secondary" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="button-primary" disabled={saving}>{saving ? 'Saving…' : account.profile ? 'Save Changes' : 'Save Profile'}<Icon name={saving ? 'clock' : 'checkcircle2'} className="w-4 h-4" /></button></div>
    </form>
  </Panel>;
}
function AccountProfile({ role, setupRole, account, requestApi, setAccountState, notify }) {
  const profile = account.profile || {};
  const participant = role === 'participant';
  const organizer = role === 'organizer';
  const [editing,setEditing] = useState(account.profile_setup_pending);
  const [profileRole,setProfileRole] = useState(['participant','organizer','recruiter'].includes(setupRole) ? setupRole : role);
  const name = participant ? (profile.full_name || account.display_name) :
    organizer ? (profile.organization_name || account.display_name) : (profile.recruiter_name || account.display_name);
  const subtitle = participant ? profile.current_status : organizer ? profile.organizer_type : profile.recruiter_designation;
  const fields = participant ? [
    ['Full name', profile.full_name || account.display_name],
    ['Email', account.email],
    ['Current status', profile.current_status],
    ['University, college, school, or workplace', profile.institution_name],
    ['Department', profile.department], ['Graduation year', profile.graduation_year],
    ['Codeforces handle', profile.codeforces_handle], ['AtCoder handle', profile.atcoder_handle],
    ['Competition achievements (self-reported)', profile.achievements], ['Portfolio', profile.portfolio_url],
    ['Bio', profile.bio],
    ['Skills', profile.skills],
    ['GitHub URL', profile.github_url],
    ['LinkedIn URL', profile.linkedin_url],
    ['Opportunity availability', profile.availability_preferences],
    ['Education', profile.education_info],
    ['Work experience', profile.work_experience],
    ['Profile visibility', profile.is_public]
  ] : organizer ? [
    ['Contact person', profile.contact_name],
    ['Organization name', profile.organization_name],
    ['Organizer type', profile.organizer_type],
    ['Affiliated with an institution', profile.is_affiliated ? 'Yes' : 'No'],
    ['Institution', profile.institution_name],
    ['Department', profile.department],
    ['Club or organization', profile.club_organization_name],
    ['Website', profile.website_url],
    ['Bio', profile.bio],
    ['Description', profile.description],
    ['Profile visibility', profile.is_public]
  ] : [
    ['Hiring interests', profile.hiring_interests], ['LinkedIn', profile.linkedin_url],
    ['Recruiter name', profile.recruiter_name],
    ['Company name', profile.company_name],
    ['Designation', profile.recruiter_designation],
    ['Company website', profile.company_website],
    ['Bio', profile.bio],
    ['Company description', profile.company_description],
    ['Profile visibility', profile.is_public]
  ];
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '?';
  if (editing) {
    const selectedRole = account.profile_setup_pending ? profileRole : role;
    return <>
      {account.profile_setup_pending && <Panel title="Choose your role" icon="user">
        <Field name="role" label="Account role" value={profileRole} onChange={event=>setProfileRole(event.target.value)}
          options={[{value:'participant',label:'Participant'},{value:'organizer',label:'Organizer'},{value:'recruiter',label:'Recruiter'}]} />
      </Panel>}
      <ProfileEditForm key={selectedRole} role={selectedRole} account={account} requestApi={requestApi} onCancel={()=>setEditing(false)}
        onSaved={updated=>{setAccountState({status:'loaded',account:updated});setEditing(false);notify('Your profile was saved to your Talent Square account.');}}/>
    </>;
  }
  return <><div className="profile-preview-card"><div className="profile-monogram">{profile.photo_url?<img src={profileMediaUrl(profile.photo_url)} alt={organizer?'Organization logo':'Profile photo'}/>:initials}</div><div>
      <span className="eyebrow">{role} ACCOUNT PROFILE</span><h2>{name}</h2><p>{subtitle || account.email}</p>
    </div><div className="profile-edit-actions"><button type="button" className="button-primary" onClick={()=>setEditing(true)}>{account.profile ? 'Edit Profile' : 'Set up profile'}</button></div></div>
    {!account.profile && <Notice>Set up your profile to add your details and a profile photo.</Notice>}
    {account.profile&&<><ProfileImages role={role} account={account} onSaved={updated=>setAccountState({status:'loaded',account:updated})}/>
      <Panel title="Profile sharing" icon="shieldcheck"><p>{profile.is_public?'Your profile is public.':'Your profile is private. Only you can see it.'} {profile.show_email?'Email sharing is enabled.':'Your email is hidden from public profiles.'} {profile.show_phone?'Phone sharing is enabled.':'Your phone is hidden from public profiles.'}</p>
        {profile.is_public&&<Link className="inline-link" to={'/profiles/'+account.id}>Open public profile →</Link>}
        {organizer&&<p><Link className="inline-link" to="/workspace?role=organizer&tab=competitions">Manage your competitions →</Link></p>}
      </Panel></>}
    <ProfileDetails fields={fields}/>
    <p className="preview-notice"><Icon name="info" className="w-4 h-4"/><span>These details are read from your signed-in Talent Square account. Changes you save here update your account profile.</span></p>
  </>;
}
function SampleProfile({ role, db, setDb, notify, explanation }) {
  const key = role === 'participant' ? 'profile' : role === 'organizer' ? 'organizer' : 'company';
  const fields = role === 'participant' ? [
    {name:'name',label:'Full name'}, {name:'headline',label:'Headline'}, {name:'institution',label:'Institution / workplace'},
    {name:'skills',label:'Skills',hint:'Separate skills with commas.'}, {name:'github',label:'GitHub profile',type:'url',required:false},
    {name:'linkedin',label:'LinkedIn profile',type:'url',required:false}, {name:'bio',label:'About you',type:'textarea'}
  ] : [
    {name:'name',label:role==='organizer'?'Organization name':'Company name'}, {name:'website',label:'Website',type:'url'},
    {name:role==='organizer'?'institution':'location',label:role==='organizer'?'Institution / affiliation':'Location'},
    {name:'bio',label:role==='organizer'?'About the organization':'About the company',type:'textarea'}
  ];
  const name = db[key].name || 'Sample profile';
  const initials = String(name).trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '?';
  return <><Notice>{explanation || 'You are not signed in. This sample profile is a local preview and is not connected to an account.'}</Notice>
    <div className="profile-preview-card"><div className="profile-monogram">{initials}</div><div><span className="eyebrow">SAMPLE {role} PROFILE</span><h2>{name}</h2><p>{db[key].headline || db[key].bio}</p></div><Badge>Sample preview</Badge></div>
    <DemoForm key={role} title="Edit sample profile preview" initial={db[key]} fields={fields} onSave={values=>{setDb(d=>({...d,[key]:values}));notify('Sample profile saved in this browser only.');}} />
  </>;
}
function Profile({ role, setupRole, db, setDb, notify, accountState, account, requestApi, setAccountState }) {
  if (accountState.status === 'loading') return <Panel title="Loading profile" icon="user"><p>Checking the current Talent Square account…</p></Panel>;
  if (accountState.status === 'error') return <Panel title="Profile unavailable" icon="user"><Notice error>The current Talent Square account could not be verified. Reload this page after the account service is available to view your saved profile.</Notice></Panel>;
  if (accountState.status === 'signed-out') return <SampleProfile role={role} db={db} setDb={setDb} notify={notify} explanation="You are not signed in. This sample profile is a local preview and is not connected to an account."/>;
  if (account && account.role === role) return <AccountProfile key={account.id} role={role} setupRole={setupRole} account={account} requestApi={requestApi} setAccountState={setAccountState} notify={notify}/>;
  if (account) return <Panel title="Opening your account workspace" icon="user"><p>Loading the workspace for your signed-in account…</p></Panel>;
  return <Panel title="Profile unavailable" icon="user"><Notice error>The account response did not include a verified profile. Reload this page to try again.</Notice></Panel>;
}
function SavedEvents() {
  const [ids,setIds] = useState(()=>{const saved=readStored('talentsphere-saved',[]);return Array.isArray(saved)?saved:[];});
  const [error,setError]=useState('');
  const entries=[...DATA.competitions.map(c=>({...c,path:'/competitions/'+c.id,kind:'Competition'})),...DATA.jobFairs.map(f=>({...f,path:'/job-fairs/'+f.id,kind:'Job fair'}))].filter(e=>ids.includes(e.id));
  return <Panel title="Keep something good for later" icon="sparkles">{error&&<Notice error>{error}</Notice>}{entries.length?entries.map(e=><ListItem key={e.id} title={e.title} subtitle={e.organizer} badge={e.kind} actions={<><Link className="work-text-button" to={e.path}>View details →</Link><button className="work-text-button muted" onClick={()=>{
    const next=ids.filter(id=>id!==e.id);try{localStorage.setItem('talentsphere-saved',JSON.stringify(next));setIds(next);}catch{setError('Your browser could not update saved events.');}
  }}>Remove saved event</button></>}/>):<EmptyState title="Your next favorite is out there" text="Save an event from its detail page and it will appear here." />}
    <Link className="inline-link" to="/competitions">Explore competitions →</Link></Panel>;
}
async function readActivityPages(path) {
  const rows=[];
  for(let page=0;path;page++){
    if(page>=100)throw new Error('There are too many activity records for this view. Contact support.');
    const data=await requestApi(path);rows.push(...(data.results||[]));
    if(data.next){const url=new URL(data.next,window.location.origin);if(!/^\/api\/(participant|organizer)\//.test(url.pathname))throw new Error('Invalid activity page.');path=url.pathname.slice(4)+url.search;}else path=null;
  }
  return rows;
}

function RealParticipantCompetitions({savedOnly=false}) {
  const readOnlyPilot = document.documentElement.dataset.readOnlyPilot === 'true';
  const [state,setState]=useState({status:'loading',items:[]}),[section,setSection]=useState(savedOnly?'saved':'all'),[query,setQuery]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(''),[message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;setState(s=>({...s,status:'loading'}));
    Promise.all([readActivityPages('/participant/bookmarks/?page_size=60'),readActivityPages('/participant/registrations/?page_size=60'),readActivityPages('/participant/participations/?page_size=60')]).then(([saved,registrations,reports])=>{
      const map=new Map();const entry=c=>{if(!map.has(c.id))map.set(c.id,{...c});return map.get(c.id);};
      saved.forEach(r=>entry(r.competition).bookmark=r);registrations.forEach(r=>entry(r.competition).registration=r);reports.forEach(r=>entry(r.competition).report=r);
      if(active)setState({status:'ready',items:[...map.values()]});
    }).catch(error=>{if(active)setState({status:'error',items:[],error:error.message});});
    return()=>{active=false;};
  },[revision]);
  async function action(key,path,method){if(busy)return;setBusy(key);setMessage('');try{await requestApi(path,{method,body:{}});setMessage(method==='DELETE'&&path.includes('/registrations/')?'Registration withdrawn; history retained.':'Bookmark removed.');setRevision(r=>r+1);}catch(error){setMessage(error.message);}finally{setBusy('');}}
  if(state.status==='loading')return <Panel title="Loading your competition activity" icon="clock"><p role="status">Reading your saved records…</p></Panel>;
  if(state.status==='error')return <Panel title="Competition activity unavailable" icon="info"><Notice error>{state.error}</Notice><button className="button-secondary" onClick={()=>setRevision(r=>r+1)}>Try again</button></Panel>;
  const counts={saved:state.items.filter(i=>i.bookmark).length,internal:state.items.filter(i=>i.registration?.registration_status==='active').length,external:state.items.filter(i=>i.report?.reported_status==='registered_external').length};
  const visible=state.items.filter(i=>[i.title,i.category,i.organizer].join(' ').toLowerCase().includes(query.toLowerCase())&&(section==='all'||section==='saved'&&i.bookmark||section==='internal'&&i.registration||section==='upcoming'&&i.event_start_date&&new Date(i.event_start_date)>new Date()||i.report?.reported_status===section));
  return <><Stats items={[{label:'Interested / bookmarked',value:counts.saved,icon:'sparkles',detail:'Saved to your Participant account'},{label:'Registered on Talent Square',value:counts.internal,icon:'trophy',detail:'Active internal registrations'},{label:'Registered externally',value:counts.external,icon:'code2',detail:'Self-reported; not verified'}]}/>
    <Panel title={savedOnly?'Saved competitions':'My Competitions'} icon="trophy"><p className="small-note">Bookmarks and registrations are saved to your account. Activity on an organizer’s external site is self-reported.</p>
      <Toolbar query={query} onQuery={setQuery} placeholder="Search your competition activity"><select className="form-input" aria-label="Activity section" value={section} onChange={e=>setSection(e.target.value)}>{[['all','All activity'],['saved','Saved / Interested'],['internal','Talent Square registrations (including withdrawn)'],['interested','Interested externally'],['planning','Planning to Register'],['registered_external','Registered Externally — Self-Reported'],['participated','Participated — Self-Reported'],['completed','Completed — Self-Reported'],['upcoming','Upcoming Competitions']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Toolbar>
      {message&&<p role="status">{message}</p>}
      {visible.map(item=><ListItem key={item.id} title={item.title} subtitle={[item.category,item.event_start_date?new Date(item.event_start_date).toLocaleString():'Date not provided',item.organizer].filter(Boolean).join(' · ')} badge={item.registration_mode==='internal'?'Internal registration':'External registration'}>
        {item.bookmark&&<p>Interested / bookmarked</p>}{item.registration&&<p>{item.registration.status_label} · {new Date(item.registration.registered_at).toLocaleString()}</p>}{item.report&&<><p>{item.report.status_label}</p><p className="small-note">{item.report.notice}</p></>}
        {!readOnlyPilot && <div className="work-item-actions">{item.available!==false&&<Link className="inline-link" to={'/competitions/'+item.id}>Competition details / update activity →</Link>}{item.bookmark&&<button className="button-secondary" disabled={!!busy} onClick={()=>action('bookmark-'+item.id,`/participant/competitions/${item.id}/bookmark/`,'DELETE')}>Remove bookmark</button>}
        {item.registration?.registration_status==='active'&&new Date(item.event_start_date)>new Date()&&<button className="button-secondary" disabled={!!busy} onClick={()=>{if(window.confirm('Withdraw this registration? It cannot be reopened.'))action('registration-'+item.id,`/participant/registrations/${item.registration.id}/`,'DELETE');}}>Withdraw registration</button>}</div>}
      </ListItem>)}
      {!visible.length&&<EmptyState title="No competition activity here yet" text={readOnlyPilot ? '' : 'Explore published competitions to bookmark, register internally, or add a self-reported external status.'}/>}
    </Panel></>;
}

function RealOrganizerParticipants() {
  const [events,setEvents]=useState([]),[selected,setSelected]=useState(''),[rows,setRows]=useState([]),[status,setStatus]=useState('loading'),[error,setError]=useState('');
  useEffect(()=>{let active=true;readActivityPages('/organizer/competitions/?page_size=60').then(items=>{if(active){const internal=items.filter(i=>i.registration_mode==='internal');setEvents(internal);setSelected(internal[0]?String(internal[0].id):'');setStatus('ready');}}).catch(e=>{if(active){setError(e.message);setStatus('error');}});return()=>{active=false;};},[]);
  useEffect(()=>{let active=true;if(!selected)return;setStatus('loading');readActivityPages(`/organizer/competitions/${selected}/registrations/?page_size=60`).then(items=>{if(active){setRows(items);setStatus('ready');}}).catch(e=>{if(active){setError(e.message);setStatus('error');}});return()=>{active=false;};},[selected]);
  return <Panel title="Internal competition registrations" icon="users"><p className="small-note">Only registrations for your own internal competitions. External reports are private to Participants; emails and unrelated profile details are not shown.</p><label className="work-label">Your competition<select className="form-input" aria-label="Your internal competition" value={selected} onChange={e=>setSelected(e.target.value)}>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
    {status==='loading'?<p role="status">Loading registrations…</p>:status==='error'?<Notice error>{error}</Notice>:<><div className="work-table-wrap"><table className="work-table"><thead><tr><th>Participant</th><th>Registered</th><th>Status</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.participant_name}</td><td>{new Date(r.registered_at).toLocaleString()}</td><td>{r.status_label}{r.withdrawn_at&&' · '+new Date(r.withdrawn_at).toLocaleString()}</td></tr>)}</tbody></table></div>{!rows.length&&<EmptyState title={events.length?'No registrations yet':'No internal competitions'} text="Internal registration must be selected in an organizer submission and approved before Participants can register."/>}</>}
  </Panel>;
}

function ParticipantCompetitions({db,setDb,notify}) {
  const [selected,setSelected]=useState('');
  return <><Panel title="Your competition journey" icon="trophy">{db.registrations.map(r=>{
    const c=DATA.competitions.find(c=>c.id===r.competitionId);
    return c&&<ListItem key={r.id} title={c.title} subtitle={r.team+' · '+c.date} badge={r.status} actions={<><Link className="work-text-button" to={'/competitions/'+c.id}>Event details →</Link><button className="button-secondary" onClick={()=>setSelected(selected===r.id?'':r.id)}>{selected===r.id?'Close workspace':'Open workspace'}</button></>}>
      {selected===r.id&&<div className="work-expanded"><p>Keep your team details and project link together. This sample submission is stored locally.</p>
        <DemoForm title="Your entry" initial={{team:r.team,submission:r.submission}} fields={[{name:'team',label:'Team name'},{name:'submission',label:'Project / repository link',type:'url',placeholder:'https://github.com/your-team/project'}]}
          button="Save submission preview" onSave={v=>{setDb(d=>({...d,registrations:d.registrations.map(x=>x.id===r.id?{...x,...v,status:'Submitted (preview)'}:x)}));notify('Submission preview saved on this device.');setSelected('');}} />
      </div>}</ListItem>;
  })}</Panel><Link className="button-secondary" to="/competitions">Find another challenge <Icon name="arrowright" className="w-4 h-4"/></Link></>;
}
function Applications({db,setDb,notify,recruiter=false}) {
  const [query,setQuery]=useState(''),[status,setStatus]=useState('All statuses');
  const rows=db.applications.filter(a=>(recruiter||a.name===db.profile.name||a.id==='a1')&&(status==='All statuses'||a.status===status)&&
    [a.name,db.jobs.find(j=>j.id===a.jobId)?.title,a.skills].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <Panel title={recruiter?'People behind the applications':'Your applications'} icon="briefcase">
    <Toolbar query={query} onQuery={setQuery} placeholder="Search applications"><select aria-label="Application status" className="form-input" value={status} onChange={e=>setStatus(e.target.value)}>{['All statuses','Applied','Shortlisted','Interview','Not selected','Withdrawn'].map(s=><option key={s}>{s}</option>)}</select></Toolbar>
    {rows.length?rows.map(a=><ListItem key={a.id} title={recruiter?a.name:db.jobs.find(j=>j.id===a.jobId)?.title||'Opportunity no longer available'} subtitle={recruiter?(db.jobs.find(j=>j.id===a.jobId)?.title||'Opportunity')+' · '+a.skills:'Northstar Labs · Sample application'} badge={a.status}
      actions={recruiter?<label className="inline-select-label">Review status<select aria-label={'Status for '+a.name} className="form-input" value={a.status} onChange={e=>{const value=e.target.value;setDb(d=>({...d,applications:d.applications.map(x=>x.id===a.id?{...x,status:value}:x)}));notify('Application status updated in this preview. No applicant was contacted.');}}>
        {['Applied','Shortlisted','Interview','Not selected','Withdrawn'].map(s=><option key={s}>{s}</option>)}</select></label>:
        a.status!=='Withdrawn'&&<button className="work-text-button" onClick={()=>{setDb(d=>({...d,applications:d.applications.map(x=>x.id===a.id?{...x,status:'Withdrawn'}:x)}));notify('Sample application withdrawn.');}}>Withdraw sample application</button>}/>):<EmptyState title="No matching applications" text="Try another name, opportunity, or status." onReset={()=>{setQuery('');setStatus('All statuses');}}/>}
  </Panel>;
}
function OrganizerCompetitions({db,setDb,notify}) {
  const [editing,setEditing]=useState(null),[query,setQuery]=useState('');
  const draft=readStored('talentsphere-competition-draft',{});
  return <><div className="work-section-action"><Link className="button-primary" to={route('organizer','create')}><Icon name="rocket" className="w-4 h-4"/>Create competition</Link></div>
    {editing&&<DemoForm key={editing.id} title="Edit event details" initial={editing} fields={[{name:'title',label:'Competition title'},{name:'date',label:'Event date',type:'date'},{name:'description',label:'Description',type:'textarea'}]}
      onSave={v=>{setDb(d=>({...d,events:d.events.map(e=>e.id===editing.id?{...e,...v}:e)}));setEditing(null);notify('Event details saved in this preview.');}}><button type="button" className="work-text-button" onClick={()=>setEditing(null)}>Cancel editing</button></DemoForm>}
    <Panel title="Your events" icon="trophy"><Toolbar query={query} onQuery={setQuery} placeholder="Search your competitions"/>
      {draft?.title&&<ListItem title={draft.title} subtitle="Saved on this device" badge="Local draft" actions={<Link className="work-text-button" to={route('organizer','create')}>Continue draft →</Link>}/>}
      {db.events.filter(e=>e.title.toLowerCase().includes(query.toLowerCase())).map(e=><ListItem key={e.id} title={e.title} subtitle={e.date+' · '+e.registrations+' sample registrations'} badge={e.status} actions={<>
        <button className="work-text-button" onClick={()=>setEditing(e)}>Edit details</button><Link className="work-text-button" to={route('organizer','participants')}>Participants →</Link>
        <button className="work-text-button muted" onClick={()=>{setDb(d=>({...d,events:d.events.map(x=>x.id===e.id?{...x,status:x.status==='Paused'?'Under review':'Paused'}:x)}));notify('Competition status updated in this preview.');}}>{e.status==='Paused'?'Return to review':'Pause event'}</button></>}/>)}
      {!db.events.some(e=>e.title.toLowerCase().includes(query.toLowerCase()))&&<EmptyState title="No events match" text="Try a different competition title." onReset={()=>setQuery('')}/>}
    </Panel></>;
}
function RealOrganizerCompetitions({requestApi,accountState,account}) {
  const [items,setItems]=useState([]),[loadState,setLoadState]=useState('loading'),[query,setQuery]=useState(''),[statusFilter,setStatusFilter]=useState('All');
  const [editing,setEditing]=useState(null),[loadError,setLoadError]=useState('');
  useEffect(()=>{
    let active=true;
    if(accountState.status!=='loaded'||account?.role!=='organizer'){
      setLoadState(accountState.status==='loading'?'loading':accountState.status==='error'?'error':'signed-out');
      return()=>{active=false;};
    }
    setLoadState('loading');setLoadError('');
    requestApi('/organizer/competitions/?page_size=60').then(result=>{
      if(active){setItems(result.results||[]);setLoadState('ready');}
    }).catch(error=>{
      if(active){setLoadError(error.message||'Your competition submissions could not be loaded.');setLoadState('error');}
    });
    return()=>{active=false;};
  },[requestApi,accountState.status,account?.role]);
  function onSaved(saved){
    setItems(current=>current.some(item=>item.id===saved.id)?current.map(item=>item.id===saved.id?saved:item):[saved,...current]);
    setEditing(null);
  }
  if(editing)return <SubmitCompetitionPage embedded accountState={accountState} account={account} submission={editing} onSaved={onSaved} onCancel={()=>setEditing(null)}/>;
  if(loadState==='loading')return <Panel title="Loading your competitions" icon="clock"><p>Getting submissions linked to your Organizer account…</p></Panel>;
  if(loadState==='error')return <Panel title="Your competitions are unavailable" icon="info"><Notice error>{loadError||'The account service could not verify your submissions.'}</Notice></Panel>;
  if(loadState==='signed-out')return <Panel title="Organizer sign-in required" icon="shieldcheck"><p>Sign in as an Organizer to create and manage competition submissions.</p><div className="form-actions"><Link className="button-primary" to={'/login?next='+encodeURIComponent('/workspace?role=organizer&tab=competitions')}>Sign in</Link><Link className="button-secondary" to="/signup?role=organizer">Create Organizer account</Link></div></Panel>;
  const visible=items.filter(item=>(statusFilter==='All'||item.submission_status===statusFilter)&&[item.title,item.host_organization,item.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const counts=['Draft','Pending Review','Published','Rejected'].map(status=>({status,count:items.filter(item=>item.submission_status===status).length}));
  const date=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Date not set';
  return <>
    <div className="work-section-action"><Link className="button-primary" to={route('organizer','create')}><Icon name="rocket" className="w-4 h-4"/>Create competition</Link></div>
    <div className="profile-edit-status-grid">{counts.map(item=><Panel key={item.status} title={item.status} icon="trophy"><strong>{item.count}</strong></Panel>)}</div>
    <Panel title="My Competitions" icon="trophy"><Toolbar query={query} onQuery={setQuery} placeholder="Search your competitions">
      <select className="form-input" aria-label="Filter by submission status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}>{['All','Draft','Pending Review','Published','Rejected'].map(status=><option key={status}>{status}</option>)}</select>
    </Toolbar>
      {visible.map(item=><ListItem key={item.id} title={item.title||'Untitled draft'} subtitle={`${item.category||'CSE category not set'} · ${date(item.event_start_date)} · ${item.host_organization||'Host not set'}`} badge={item.submission_status} actions={item.editable&&<button type="button" className="work-text-button" onClick={()=>setEditing(item)}>Edit and resubmit</button>}>
        <p className="work-item-copy">Host type: {item.host_type==='university'?'University-hosted':item.host_type==='outside_university'?'Outside-university':'Not set'}{item.university_name?` · ${item.university_name}`:''}</p>
        {item.review_notes&&<div className="import-warning"><Icon name="info" className="w-4 h-4"/>Administrator note: {item.review_notes}</div>}
        {!item.editable&&item.submission_status==='Pending Review'&&<p className="small-note">This submission is locked while it is being reviewed.</p>}
        {item.submission_status==='Published'&&<Link className="inline-link" to={'/competitions/'+item.id}>View public listing →</Link>}
      </ListItem>)}
      {!visible.length&&<EmptyState title={items.length?'No submissions match':'No competitions submitted yet'} text={items.length?'Change the status filter or search another title.':'Create a competition to save a draft or send it to administrator review.'}/>}
    </Panel>
  </>;
}
function Participants({db,setDb,notify,results=false}) {
  const [query,setQuery]=useState('');
  return <Panel title={results?'Prepare competition results':'Your participants'} icon={results?'trendingup':'users'}>
    <Toolbar query={query} onQuery={setQuery} placeholder="Search participants or teams"/>
    <div className="work-table-wrap"><table className="work-table"><thead><tr><th>Participant / team</th><th>Competition</th><th>{results?'Score (0–100)':'Registration'}</th></tr></thead>
      <tbody>{db.participants.filter(p=>[p.name,p.team].join(' ').toLowerCase().includes(query.toLowerCase())).map(p=><tr key={p.id}><td><strong>{p.name}</strong><small>{p.team}</small></td><td>{p.event}</td><td>{results?
        <input className="form-input score-input" aria-label={'Score for '+p.name} type="number" min="0" max="100" value={p.score} onChange={e=>{const value=e.target.value;setDb(d=>({...d,participants:d.participants.map(x=>x.id===p.id?{...x,score:value}:x)}));}}/>:
        <select className="form-input" aria-label={'Registration for '+p.name} value={p.status} onChange={e=>{const value=e.target.value;setDb(d=>({...d,participants:d.participants.map(x=>x.id===p.id?{...x,status:value}:x)}));notify('Sample registration updated.');}}>{['Confirmed','Pending','Cancelled'].map(s=><option key={s}>{s}</option>)}</select>}</td></tr>)}</tbody></table></div>
    {!db.participants.some(p=>[p.name,p.team].join(' ').toLowerCase().includes(query.toLowerCase()))&&<EmptyState title="No participants match" text="Try another participant or team name."/>}
    {results&&<div className="results-submit"><p>Scores are a local preview. Send complete results to the admin review queue before they affect any standings.</p><button className="button-primary" onClick={()=>{
      if(db.participants.some(p=>p.score===''||!Number.isFinite(Number(p.score))||Number(p.score)<0||Number(p.score)>100)){notify('Enter a score from 0 to 100 for every participant.',true);return;}
      setDb(d=>({...d,results:[{id:uid('result'),event:'Campus Innovation Sprint',status:'Pending',entries:d.participants.map(p=>({name:p.name,team:p.team,score:Number(p.score)})),time:stamp()},...d.results]}));notify('Sample results added to the admin review queue.');
    }}>Send results for review</button></div>}
  </Panel>;
}
function Opportunities({db,setDb,notify}) {
  const [editor,setEditor]=useState(null),[query,setQuery]=useState('');
  return <><div className="work-section-action"><button className="button-primary" onClick={()=>setEditor({id:uid('job'),title:'',type:'Internship',location:'',description:'',skills:'',status:'Draft'})}>Create opportunity <Icon name="arrowright" className="w-4 h-4"/></button></div>
    {editor&&<DemoForm key={editor.id} title={db.jobs.some(j=>j.id===editor.id)?'Edit opportunity':'A new opportunity'} initial={editor} fields={[{name:'title',label:'Role title'},{name:'type',label:'Employment type',options:['Internship','Full-time','Part-time','Contract']},{name:'location',label:'Location / work arrangement'},{name:'skills',label:'Required skills'},{name:'description',label:'Role description',type:'textarea'}]} button="Save opportunity"
      onSave={v=>{setDb(d=>({...d,jobs:d.jobs.some(j=>j.id===editor.id)?d.jobs.map(j=>j.id===editor.id?{...editor,...v}:j):[...d.jobs,{...editor,...v}]}));setEditor(null);notify('Opportunity saved on this device.');}}><button type="button" className="work-text-button" onClick={()=>setEditor(null)}>Cancel</button></DemoForm>}
    <Panel title="Opportunities at your company" icon="briefcase"><Toolbar query={query} onQuery={setQuery} placeholder="Search opportunities"/>
      {db.jobs.filter(j=>j.title.toLowerCase().includes(query.toLowerCase())).map(j=><ListItem key={j.id} title={j.title} subtitle={j.type+' · '+j.location} badge={j.status} actions={<><button className="work-text-button" onClick={()=>setEditor(j)}>Edit role</button>
        <Link className="work-text-button" to={route('recruiter','applicants')}>Review applicants →</Link><button className="button-secondary" onClick={()=>{setDb(d=>({...d,jobs:d.jobs.map(x=>x.id===j.id?{...x,status:x.status==='Open'?'Closed':'Open'}:x)}));notify('Opportunity status updated in this preview.');}}>{j.status==='Open'?'Close role':'Open role preview'}</button></>}><p className="work-item-copy">{j.description}</p></ListItem>)}
      {!db.jobs.some(j=>j.title.toLowerCase().includes(query.toLowerCase()))&&<EmptyState title="No opportunities match" text="Try another role title."/>}
    </Panel></>;
}
function Talent({db,setDb,notify}) {
  const [query,setQuery]=useState(''),[shortlist,setShortlist]=useState(false);
  const people=DATA.rankings.topTalent.filter(p=>(!shortlist||db.shortlisted.includes(p.handle))&&[p.name,p.title,p.institution,p.category,...p.badges].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <Panel title="People with something to show" icon="users"><Toolbar query={query} onQuery={setQuery} placeholder="Search names, skills, or institutions">
    <button className="button-secondary" aria-pressed={shortlist} onClick={()=>setShortlist(!shortlist)}>{shortlist?'Show all talent':'Show shortlist'}</button></Toolbar>
    <p className="work-muted">Sample profiles illustrate talent discovery. Real visibility will follow each participant's privacy settings.</p>
    <div className="talent-grid">{people.map(p=><article className="talent-card" key={p.handle}><div className="profile-monogram small">{p.name.split(' ').map(w=>w[0]).join('')}</div><h3>{p.name}</h3><span>{p.title}</span><p>{p.institution}</p><div className="tag-list">{p.badges.slice(0,2).map(b=><span key={b}>{b}</span>)}</div><small>{p.availability}</small>
      <button className="button-secondary full-width" aria-pressed={db.shortlisted.includes(p.handle)} onClick={()=>{setDb(d=>({...d,shortlisted:d.shortlisted.includes(p.handle)?d.shortlisted.filter(h=>h!==p.handle):[...d.shortlisted,p.handle]}));notify('Talent shortlist updated on this device.');}}>{db.shortlisted.includes(p.handle)?'Remove from shortlist':'Save to shortlist'}</button></article>)}</div>
    {!people.length&&<EmptyState title="No profiles match" text="Try another search or return to all talent." onReset={()=>{setQuery('');setShortlist(false);}}/>}
  </Panel>;
}
function WorkspaceAccountSummary({role, account}) {
  const profile = account.profile || {};
  const participant = role === 'participant';
  const organizer = role === 'organizer';
  const name = participant ? (profile.full_name || account.display_name) :
    organizer ? (profile.organization_name || account.display_name) : (profile.company_name || account.display_name);
  const details = participant ? [profile.current_status, profile.institution_name] :
    organizer ? [profile.organizer_type, profile.institution_name] : [profile.recruiter_name, profile.recruiter_designation];
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '?';
  return <div className="workspace-account-summary">
    <div className="profile-preview-card"><div className="profile-monogram">{initials}</div><div>
      <span className="eyebrow">SIGNED-IN {role.toUpperCase()} ACCOUNT</span><h2>{name}</h2>
      <p>{details.filter(Boolean).join(' · ') || account.email}</p>
    </div><Badge>From your account</Badge></div>
    <Link className="inline-link" to={route(role, 'profile')}>View saved account profile →</Link>
  </div>;
}
function WorkspaceOverview({role,db,account,accountState,requestApi}) {
  const participant=role==='participant',organizer=role==='organizer';
  const [organizerCompetitions,setOrganizerCompetitions]=useState({status:'loading',count:0,results:[]});
  useEffect(()=>{
    if(!organizer)return;
    if(accountState?.status!=='loaded'||account?.role!=='organizer'){
      setOrganizerCompetitions({status:accountState?.status==='signed-out'?'signed-out':accountState?.status==='error'?'error':'loading',count:0,results:[]});
      return;
    }
    let active=true;
    setOrganizerCompetitions({status:'loading',count:0,results:[]});
    requestApi('/organizer/competitions/?page_size=60').then(result=>{
      if(active)setOrganizerCompetitions({status:'ready',count:result.count||0,results:Array.isArray(result.results)?result.results:[]});
    }).catch(()=>{
      if(active)setOrganizerCompetitions({status:'error',count:0,results:[]});
    });
    return()=>{active=false;};
  },[organizer,accountState?.status,account?.role,account?.email,requestApi]);
  const organizerCountLabel=organizerCompetitions.status==='ready'?organizerCompetitions.count:'—';
  const organizerStatusDetail=organizerCompetitions.status==='loading'?'Loading your competition submissions':
    organizerCompetitions.status==='signed-out'?'Sign in as an Organizer':
    organizerCompetitions.status==='error'?'competition submissions unavailable':
    organizerCompetitions.count>organizerCompetitions.results.length?'Latest 60 competition submissions':
    'Saved to your Talent Square account';
  const organizerBreakdownAvailable=organizerCompetitions.status==='ready'&&organizerCompetitions.count<=organizerCompetitions.results.length;
  const items=participant?[{label:'Your competitions',value:db.registrations.length,icon:'trophy',detail:'Challenges on your calendar'},{label:'Active applications',value:db.applications.filter(a=>a.id==='a1'&&a.status!=='Withdrawn').length,icon:'briefcase',detail:'Your next career move'}]:
    organizer?[{label:'Your competitions',value:organizerCountLabel,icon:'trophy',detail:organizerStatusDetail},{label:'Awaiting review',value:organizerBreakdownAvailable?organizerCompetitions.results.filter(item=>item.submission_status==='Pending Review').length:'—',icon:'clock',detail:organizerBreakdownAvailable?'Pending administrator review':'From your account submissions'},{label:'Drafts to finish',value:organizerBreakdownAvailable?organizerCompetitions.results.filter(item=>item.submission_status==='Draft'||item.submission_status==='Rejected').length:'—',icon:'clock',detail:organizerBreakdownAvailable?'Draft or rejected submissions':'From your account submissions'}]:
    [{label:'Open opportunities',value:db.jobs.filter(j=>j.status==='Open').length,icon:'briefcase',detail:'Make room for new talent'},{label:'Applications',value:db.applications.length,icon:'users',detail:'Meet your next teammates'},{label:'Saved talent',value:db.shortlisted.length,icon:'sparkles',detail:'People on your shortlist'}];
  return <>{account && account.role === role && <WorkspaceAccountSummary role={role} account={account}/>}<Stats items={items}/><div className="workspace-welcome"><div><span className="eyebrow">{participant?'KEEP YOUR MOMENTUM':organizer?'BRING PEOPLE TOGETHER':'BUILD YOUR NEXT GREAT TEAM'}</span>
    <h2>{participant?'Small steps. Big possibilities.':organizer?'Give great ideas a place to grow.':'The right people make the difference.'}</h2><p>{participant?'Find a challenge, polish your profile, and keep moving toward the work you want to do.':organizer?'Create a thoughtful competition and help a new community of builders find their next challenge.':'Create a clear opportunity and discover talent through the work they have already done.'}</p>
    <Link className="button-primary" to={participant?'/competitions':route(role,organizer?'create':'opportunities')}>{participant?'Find a competition':organizer?'Create a competition':'Manage opportunities'}<Icon name="arrowright" className="w-4 h-4"/></Link></div><div className="welcome-orbit"><Icon name={participant?'rocket':organizer?'trophy':'building2'} className="w-16 h-16"/></div></div>
    <div className="work-two-columns"><Panel title={participant?'On your radar':organizer?'Your next actions':'Your hiring checklist'} icon="checkcircle2"><ul className="work-action-list">
      {(participant?[['Review your competitions','competitions'],['Complete your profile','profile'],['Track your applications','applications']]:
        organizer?[['Review participant registrations','participants'],['Prepare competition results','results'],['Update organization details','profile']]:
        [['Review new applicants','applicants'],['Discover promising talent','talent'],['Update your company profile','profile']]).map(([label,target])=><li key={target}><Link to={route(role,target)}>{label}<span>→</span></Link></li>)}
    </ul></Panel><Notifications accountState={accountState} account={account} compact /></div></>;
}
export function WorkspacePage({search, canAccessAdmin}) {
  const params=new URLSearchParams(search),requestedRole=['participant','organizer','recruiter'].includes(params.get('role'))?params.get('role'):'participant';
  const requestedTab=params.get('tab');
  const [db,setDb,error]=useDemoStore(),[feedback,setFeedback]=useState(null);
  const [accountState,setAccountState]=useState({status:'loading',account:null});
  const account=accountState.status==='loaded'&&accountState.account?.authenticated?accountState.account:null;
  const role=account?account.role:requestedRole;
  const organizerSubmission=requestedRole==='organizer'&&requestedTab==='create';
  const tab=menus[role].some(([id])=>id===requestedTab)?requestedTab:'overview';
  useEffect(()=>{
    let active=true,requestId=0;
    const loadAccount=async(event)=>{
      const currentRequest=++requestId;
      setAccountState(previous=>event?.type!=='talent-account-change'&&previous.status==='loaded'&&previous.account?.authenticated?previous:{status:'loading',account:null});
      try{
        const account=await requestApi('/auth/me/');
        if(account?.authenticated===false){
          if(active&&currentRequest===requestId)setAccountState({status:'signed-out',account:null});
          return;
        }
        if(account?.authenticated!==true||!['participant','organizer','recruiter'].includes(account.role)||!account.display_name||!account.email){
          throw new Error('The account service returned an invalid account response.');
        }
        if(active&&currentRequest===requestId)setAccountState({status:'loaded',account});
      }catch(error){
        if(active&&currentRequest===requestId){
          if(error.status===401)setAccountState({status:'signed-out',account:null});
          else setAccountState(previous=>previous.status==='loaded'&&previous.account?.authenticated?previous:{status:'error',account:null});
        }
      }
    };
    loadAccount();
    window.addEventListener('focus',loadAccount);
    window.addEventListener('talent-account-change',loadAccount);
    return()=>{active=false;requestId+=1;window.removeEventListener('focus',loadAccount);window.removeEventListener('talent-account-change',loadAccount);};
  },[]);
  useEffect(()=>{
    if(!account||requestedRole===account.role||organizerSubmission)return;
    const nextTab=menus[account.role].some(([id])=>id===requestedTab)?requestedTab:'overview';
    window.history.replaceState({},'',route(account.role,nextTab));
    window.dispatchEvent(new PopStateEvent('popstate'));
  },[account,requestedRole,requestedTab,organizerSubmission]);
  useEffect(()=>setFeedback(null),[role,tab]);
  const notify=(text,error=false)=>setFeedback({text,error});
  const props={db,setDb,notify};
  let body;
  if(organizerSubmission)body=<SubmitCompetitionPage embedded accountState={accountState} account={account} navigate={navigate}/>;
  else if(accountState.status==='loaded'&&account?.role==='participant'&&['overview','competitions','saved'].includes(tab))body=<><WorkspaceAccountSummary role={role} account={account}/>
    {!account.profile
      ? document.documentElement.dataset.readOnlyPilot === 'true'
        ? <Panel title="Competition activity" icon="trophy"><p>A saved Participant profile is required to view competition activity.</p></Panel>
        : <Panel title="Complete your Participant profile" icon="user"><p>Save your profile to view competition activity, bookmarks, and registrations.</p><Link className="button-secondary" to={route('participant','profile')}>Open My profile</Link></Panel>
      : <RealParticipantCompetitions key={account.id+'-'+tab} savedOnly={tab==='saved'}/>}
    {tab==='overview' && <Notifications accountState={accountState} account={account} compact />}</>;
  else if(['loading','error'].includes(accountState.status)&&role==='participant'&&['overview','competitions','saved'].includes(tab))body=<Panel title="Participant competition activity" icon="clock"><p>{accountState.status==='loading'?'Checking your Participant session?':'Account service unavailable. Reload to try again.'}</p></Panel>;
  else if(['loading','error'].includes(accountState.status)&&role==='organizer'&&tab==='participants')body=<Panel title="Organizer registrations" icon="clock"><p>{accountState.status==='loading'?'Checking your Organizer session?':'Account service unavailable. Reload to try again.'}</p></Panel>;
  else if(accountState.status==='loaded'&&account?.role==='organizer'&&tab==='participants')body=<RealOrganizerParticipants/>;
  else if(tab==='fairs')body=<JobFairs.Participant/>;
  else if(tab==='overview')body=<WorkspaceOverview role={role} db={db} account={account} accountState={accountState} requestApi={requestApi}/>;
  else if(tab==='profile')body=<Profile role={role} setupRole={params.get('setupRole')} {...props} accountState={accountState} account={account} requestApi={requestApi} setAccountState={setAccountState}/>;
  else if(tab==='settings')body=<Settings {...props} requestApi={requestApi} navigate={navigate} accountState={accountState} account={account} setAccountState={setAccountState}/>;
  else if(tab==='notifications')body=<Notifications accountState={accountState} account={account}/>;
  else if(tab==='saved')body=<SavedEvents/>;
  else if(tab==='competitions')body=role==='organizer'?<RealOrganizerCompetitions requestApi={requestApi} accountState={accountState} account={account}/>:<ParticipantCompetitions {...props}/>;
  else if(tab==='create')body=<SubmitCompetitionPage embedded accountState={accountState} account={account} navigate={navigate}/>;
  else if(tab==='applications'||tab==='applicants')body=<Applications {...props} recruiter={role==='recruiter'}/>;
  else if(tab==='participants'||tab==='results')body=<Participants {...props} results={tab==='results'}/>;
  else if(tab==='opportunities')body=<Opportunities {...props}/>;
  else if(tab==='talent')body=<Talent {...props}/>;
  const heading=organizerSubmission?'Submit competition':tab==='overview'?(role==='participant'?'Make your next move.':role==='organizer'?'Bring your community together.':'Find your next great teammate.'):menus[role].find(([id])=>id===tab)[1];
  return <Shell role={role} tab={tab} menu={menus[role]} heading={heading} onRoleChange={r=>navigate(route(r))} authenticated={!!account && account.role===role} allowRolePreview={accountState.status==='signed-out'} canAccessAdmin={canAccessAdmin}>
    {error&&<Notice error>{error}</Notice>}{feedback&&<div className="workspace-feedback"><Notice error={feedback.error}>{feedback.text}</Notice><button aria-label="Dismiss update" onClick={()=>setFeedback(null)}>×</button></div>}
    <div key={(account?.id || 'signed-out')+'-'+role+'-'+tab}>{body}</div>
  </Shell>;
}
function ApprovalQueue({notify}) {
  const [filter,setFilter]=useState('pending_review'),[page,setPage]=useState(1);
  const [selected,setSelected]=useState(null),[note,setNote]=useState('');
  const [data,setData]=useState(null),[error,setError]=useState('');
  const [busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setData(null);setError('');
    requestApi('/competition-review/?'+new URLSearchParams({status:filter,page}),{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted)setData(result);})
      .catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return()=>controller.abort();
  },[filter,page,revision]);
  async function decide(item,action) {
    if(action==='reject'&&!note.trim()){notify('Add a review note before rejecting this submission.',true);return;}
    setBusy(true);
    try {
      await requestApi('/competition-review/'+item.id+'/',{method:'PATCH',body:{action,note}});
      setSelected(null);setNote('');setPage(1);setRevision(value=>value+1);
      notify(action==='approve'?'Competition approved and published.':'Competition sent back to the organizer.');
    } catch(error){notify(error.message,true);}finally{setBusy(false);}
  }
  return <Panel title="Organizer competition submissions" icon="checkcircle2">
    <div className="work-panel-actions">
      <span>{data?.count??0} submissions</span>
      <select className="form-input" aria-label="Approval filter" value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);setSelected(null);}}>
        {[['pending_review','Pending review'],['published','Published'],['rejected','Rejected'],['all','All statuses']].map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </div>
    {error&&<Notice error>{error}</Notice>}
    {!error&&!data&&<p role="status">Loading competition submissions…</p>}
    {data?.results.map(item=><ListItem key={item.id} title={item.title||'Untitled draft'} subtitle={item.organizer+' · '+item.category} badge={item.submission_status}
      actions={<button className="work-text-button" onClick={()=>{setSelected(selected===item.id?null:item.id);setNote(item.review_notes||'');}}>{selected===item.id?'Close review':'Review submission'}</button>}>
      {selected===item.id&&<div className="work-expanded">
        <p>{item.description}</p>
        <dl className="review-grid">{[['Host',item.host_organization],['Location',item.location],['Start',item.event_start_date&&new Date(item.event_start_date).toLocaleString()],['Deadline',item.registration_deadline&&new Date(item.registration_deadline).toLocaleString()],['Registration',item.registration_mode],['Eligibility',item.eligibility]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'Not provided'}</dd></div>)}</dl>
        {item.source_url&&/^https?:\/\//i.test(item.source_url)&&<p><a className="inline-link" href={item.source_url} target="_blank" rel="noopener noreferrer">Original announcement ↗</a></p>}
        {item.submission_status==='Pending Review'?<>
          <label className="work-label">Review note<textarea className="form-input" rows={3} maxLength={5000} value={note} onChange={event=>setNote(event.target.value)}/></label>
          <div className="work-item-actions"><button className="button-primary" disabled={busy} onClick={()=>decide(item,'approve')}>Approve and publish</button><button className="button-secondary" disabled={busy} onClick={()=>decide(item,'reject')}>Reject</button></div>
        </>:item.review_notes&&<p>{item.review_notes}</p>}
      </div>}
    </ListItem>)}
    {data?.results.length===0&&<EmptyState title="This queue is clear" text="Choose another status to see more submissions."/>}
    {(data?.previous||data?.next)&&<div className="work-item-actions"><button className="button-secondary" disabled={!data.previous} onClick={()=>setPage(value=>value-1)}>Previous</button><button className="button-secondary" disabled={!data.next} onClick={()=>setPage(value=>value+1)}>Next</button></div>}
  </Panel>;
}
function People({db,setDb,notify}) {
  const [query,setQuery]=useState('');
  return <Panel title="People & organizations" icon="users"><Toolbar query={query} onQuery={setQuery} placeholder="Search names or account roles"/>
    {db.users.filter(u=>[u.name,u.role].join(' ').toLowerCase().includes(query.toLowerCase())).map(u=><ListItem key={u.id} title={u.name} subtitle={u.role+' · Sample account'} badge={u.status}
      actions={<button className="button-secondary" onClick={()=>{setDb(d=>({...d,users:d.users.map(x=>x.id===u.id?{...x,status:x.status==='Active'?'Paused':'Active'}:x)}));notify('Sample account status changed. No real account was affected.');}}>{u.status==='Active'?'Pause sample account':'Restore sample account'}</button>}/>)}
    {!db.users.some(u=>[u.name,u.role].join(' ').toLowerCase().includes(query.toLowerCase()))&&<EmptyState title="No accounts match" text="Try another name or role."/>}
  </Panel>;
}
function ResultsReview({db,setDb,notify}) {
  return <><Panel title="Results awaiting review" icon="trendingup">{db.results.length?db.results.map(r=><ListItem key={r.id} title={r.event} subtitle={r.time+' · '+r.entries.length+' entries'} badge={r.status}
    actions={r.status==='Pending'&&<><button className="button-primary" onClick={()=>{setDb(d=>({...d,results:d.results.map(x=>x.id===r.id?{...x,status:'Approved'}:x)}));notify('Results approved in this preview. Public ranking points are unchanged.');}}>Approve result preview</button><button className="button-secondary" onClick={()=>{setDb(d=>({...d,results:d.results.map(x=>x.id===r.id?{...x,status:'Changes requested'}:x)}));notify('Result review updated.');}}>Request changes</button></>}>
      <div className="results-entries">{r.entries.slice().sort((a,b)=>b.score-a.score).map((e,i)=><div key={e.name}><strong>#{i+1} {e.name}</strong><span>{e.score} / 100</span></div>)}</div>
    </ListItem>):<EmptyState title="No submitted results yet" text="Use the organizer Results tab to score sample entries and send them here."/>}<Link className="inline-link" to={route('organizer','results')}>Open organizer results →</Link></Panel>
    <Panel title="Clear rules. Credible rankings." icon="shieldcheck"><p>Verify organizer results and publish a consistent scoring policy before changing public standings. This preview keeps the existing sample leaderboard intact.</p><Link className="inline-link" to="/rankings">View the sample leaderboard →</Link></Panel></>;
}
function AdminPage({search}) {
  const params=new URLSearchParams(search),tab=adminMenu.some(([id])=>id===params.get('tab'))?params.get('tab'):'overview';
  const [db,setDb,error]=useDemoStore(),[feedback,setFeedback]=useState(null);
  useEffect(()=>setFeedback(null),[tab]);
  const notify=(text,error=false)=>setFeedback({text,error}),props={db,setDb,notify};
  const content={
    overview:()=> <Panel title="Event review" icon="checkcircle2">
      <p>Review organizer-submitted events before they appear in the public directories.</p>
      <div className="work-item-actions">
        <Link className="button-primary" to={adminRoute('approvals')}>Review competitions</Link>
        <Link className="button-secondary" to={adminRoute('fairs')}>Review job fairs</Link>
      </div>
    </Panel>,
    approvals:()=> <ApprovalQueue notify={notify}/>,
    users:()=> <People {...props}/>,
    rankings:()=> <ResultsReview {...props}/>,
    fairs:()=> <JobFairs.Review/>
  };
  const liveHeadings={overview:'Admin workspace',approvals:'Competition review',fairs:'Job fair review'};
  const live=Object.hasOwn(liveHeadings,tab);
  return <Shell admin live={live} tab={tab} menu={adminMenu} heading={live?liveHeadings[tab]:'Preview only · '+adminMenu.find(([id])=>id===tab)[1]}>
    {!live&&<Notice>This section uses sample data. <Link className="inline-link" to={adminRoute('approvals')}>Review organizer submissions →</Link></Notice>}
    {error&&<Notice error>{error}</Notice>}{feedback&&<div className="workspace-feedback"><Notice error={feedback.error}>{feedback.text}</Notice><button aria-label="Dismiss update" onClick={()=>setFeedback(null)}>×</button></div>}
    <div key={tab}>{content[tab]()}</div>
  </Shell>;
}
