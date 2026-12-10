import { useEffect, useState } from 'react';

import DATA from './data.js';
import { requestApi } from './api.js';
import { Icon } from './Icon.jsx';
import { Link, SUBMIT_PATH } from './navigation.jsx';
import { Field, Notice, PageHeader, Panel, focusError, formErrors } from './components.jsx';

function datetimeLocal(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function SubmitCompetitionPage({ embedded = false, accountState, account, submission = null, onSaved, onCancel }) {
  const initialValues = () => ({
    title: submission?.title || '', description: submission?.description || '', host_organization: submission?.host_organization || '',
    host_type: submission?.host_type || '', university_name: submission?.university_name || '',
    institution_affiliation: submission?.institution_affiliation || '', competition_category: submission?.category || '',
    event_mode: submission?.mode || '', location: submission?.location || '', event_start_date: datetimeLocal(submission?.event_start_date),
    event_end_date: datetimeLocal(submission?.event_end_date), registration_deadline: datetimeLocal(submission?.registration_deadline),
    eligibility: submission?.eligibility || '',
    team_size: submission?.team_size || '', prize_pool: submission?.prize_pool || '',
    registration_fee: submission?.registration_fee ?? '', registration_fee_currency: submission?.registration_fee_currency || 'BDT',
    tags: Array.isArray(submission?.tags) ? submission.tags.join(', ') : ''
  });
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({}), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('edit'), [savedSubmission, setSavedSubmission] = useState(null);
  useEffect(() => { setValues(initialValues()); setErrors({}); setStage('edit'); setNotice(''); setSavedSubmission(null); }, [submission]);
  const isOrganizer = account?.authenticated && account.role === 'organizer';
  const field = (name, label, extra = {}) => <Field name={name} label={label} value={values[name] ?? ''} error={errors[name]} onChange={event => {
    setValues(current => ({ ...current, [name]: event.target.value })); setErrors(current => ({ ...current, [name]: '' })); setNotice('');
  }} {...extra} />;

  async function save(asDraft) {
    if (busy) return;
    setBusy(true); setErrors({}); setNotice('');
    const body = { ...values,
      event_start_date: values.event_start_date ? new Date(values.event_start_date).toISOString() : null,
      event_end_date: values.event_end_date ? new Date(values.event_end_date).toISOString() : null,
      registration_deadline: values.registration_deadline ? new Date(values.registration_deadline).toISOString() : null,
      registration_fee: values.registration_fee === '' ? null : values.registration_fee,
      tags: values.tags.split(',').map(tag => tag.trim()).filter(Boolean)
    };
    if (submission) body.submit_for_review = !asDraft;
    else body.save_as_draft = asDraft;
    try {
      const result = await requestApi(submission ? `/organizer/competitions/${submission.id}/` : '/competitions/', {
        method: submission ? 'PATCH' : 'POST', body
      });
      setSavedSubmission(result);
      setNotice(asDraft ? 'The draft was saved to your Talent Square account.' : 'The submission is now pending review.');
      setStage('complete');
      onSaved?.(result);
    } catch (error) {
      const apiErrors = {};
      Object.entries(error.data || {}).forEach(([key, messages]) => {
        if (key !== 'detail' && key !== 'non_field_errors') apiErrors[key] = Array.isArray(messages) ? messages.join(' ') : String(messages);
      });
      setErrors(apiErrors);
      setNotice(error.data?.detail || error.message || 'The competition could not be saved.');
    } finally { setBusy(false); }
  }

  if (accountState?.status === 'loading' || !accountState) return <Panel title="Checking Organizer session" icon="clock"><p>Verifying your Talent Square account…</p></Panel>;
  if (accountState.status === 'error') return <Panel title="Organizer account unavailable" icon="info"><Notice error>The account service could not be reached. Reload after the backend is available.</Notice></Panel>;
  if (!isOrganizer) {
    const next = encodeURIComponent(SUBMIT_PATH);
    if (account?.profile_setup_pending) return <Panel title="Set up your Organizer profile" icon="user">
      <p>Choose Organizer in your profile and add your organization details to submit a competition.</p>
      <Link className="button-primary" to="/workspace?tab=profile&setupRole=organizer">Set up profile</Link>
    </Panel>;
    return <Panel title={account ? 'Organizer account required' : 'Organizer sign-in required'} icon="shieldcheck">
      <p>{account ? 'Sign in with an Organizer account to submit a competition.' : 'Sign in with an Organizer account or create an account and set up your Organizer profile.'}</p>
      {!account && <div className="form-actions"><Link className="button-primary" to={'/login?next=' + next}>Sign in</Link><Link className="button-secondary" to={'/signup?next=' + next}>Create account</Link></div>}
    </Panel>;
  }
  if (!account.profile) return <Panel title="Organizer profile required" icon="shieldcheck"><p>Your Organizer account has no saved organization profile. Contact support to complete the account before submitting.</p></Panel>;

  const categoryOptions = DATA.categories.filter(item => item.id !== 'all').map(item => ({ value: item.id, label: item.name }));
  return <>{!embedded && <PageHeader title="Submit a competition" description="Enter your event details and send them for staff review." icon="rocket" />}
    <div className={embedded ? 'embedded-submission detail-layout' : 'page-container detail-layout'}><div className="detail-main">
      <div className="submission-steps">{['Competition details', 'Review your event', 'Saved to your account'].map((label, index) => <div key={label} className={['edit','review','complete'].indexOf(stage) >= index ? 'active' : ''}><span>{index + 1}</span>{label}</div>)}</div>
      {stage === 'edit' && <form className="page-form" noValidate onSubmit={event => {
        event.preventDefault(); const invalid = formErrors(event.currentTarget);
        if ((values.description || '').trim().length < 40) invalid.description = 'Describe the competition in at least 40 characters.';
        if (values.event_end_date && values.event_start_date && values.event_end_date < values.event_start_date) invalid.event_end_date = 'Event end must be on or after its start.';
        if (values.registration_deadline && values.event_start_date && values.registration_deadline > values.event_start_date) invalid.registration_deadline = 'Registration must close on or before the event starts.';
        if (Object.keys(invalid).length) { setErrors(invalid); focusError(event.currentTarget, invalid); return; }
        setStage('review'); setNotice('');
      }}>
        <Panel title="Competition details" icon="rocket"><div className="form-grid">
          {field('title', 'Competition title', { maxLength: 180, placeholder: 'e.g. National CSE Innovation Hackathon' })}
          {field('competition_category', 'CSE category', { options: categoryOptions })}
        </div>
          {field('description', 'Description', { type: 'textarea', minLength: 40, hint: 'At least 40 characters. Explain the challenge and what participants will do.' })}
          <div className="form-grid">{field('host_type', 'Host type', { options: [{ value: 'university', label: 'University-hosted' }, { value: 'outside_university', label: 'Outside-university / independent' }] })}
            {field('host_organization', 'Host organization', { placeholder: 'Department, club, company, or community' })}</div>
          <div className="form-grid">{values.host_type === 'university' && field('university_name', 'Hosting university', { placeholder: 'University name' })}
            {field('institution_affiliation', 'Institution affiliation (optional)', { required: false, placeholder: 'Partner institution, if any' })}</div>
        </Panel>
        <Panel title="Dates and format" icon="calendar"><div className="form-grid">
          {field('event_mode', 'Event format', { options: [{ value: 'online', label: 'Online' }, { value: 'in_person', label: 'On-site' }, { value: 'hybrid', label: 'Hybrid' }] })}
          {field('location', 'Location or platform', { placeholder: 'e.g. Dhaka, Bangladesh or Online' })}
          {field('registration_deadline', 'Registration deadline', { type: 'datetime-local' })}
          {field('event_start_date', 'Event start date and time', { type: 'datetime-local' })}
          {field('event_end_date', 'Event end date and time (optional)', { type: 'datetime-local', required: false })}
        </div></Panel>
        <Panel title="Eligibility and registration" icon="users">
          {field('eligibility', 'Who can participate?', { type: 'textarea', placeholder: 'Explain eligibility requirements.' })}
          <p className="small-note">Participants can register on Talent Square once staff publish the competition.</p>
          {(submission?.registration_mode === 'external' || submission?.source_url) && <Notice>Saving this draft switches registration to Talent Square and removes its saved external links.</Notice>}
          <div className="form-grid">{field('team_size', 'Team size (optional)', { required: false, placeholder: 'e.g. 2–4 members' })}
            {field('prize_pool', 'Prize pool (optional)', { required: false, placeholder: 'e.g. BDT 50,000 and certificates' })}</div>
          <div className="form-grid">{field('registration_fee', 'Fee amount (optional)', { type: 'number', required: false, min: 0, step: '0.01' })}
            {field('registration_fee_currency', 'Fee currency', { options: ['BDT', 'USD', 'EUR'] })}</div>
          {field('tags', 'Tags (optional)', { required: false, placeholder: 'Python, AI, beginner friendly', hint: 'Separate tags with commas.' })}
        </Panel>
        {notice && <Notice error>{notice}</Notice>}
        <div className="form-actions"><button type="button" className="button-secondary" disabled={busy} onClick={() => save(true)}>{busy ? 'Saving…' : 'Save as draft'}</button>
          <button type="submit" className="button-primary" disabled={busy}>Review submission<Icon name="arrowright" className="w-4 h-4" /></button>
          {onCancel && <button type="button" className="work-text-button" onClick={onCancel}>Cancel</button>}</div>
      </form>}
      {stage === 'review' && <Panel title="Review your submission" icon="eye"><span className="eyebrow">{DATA.categories.find(item => item.id === values.competition_category)?.name}</span><h3 className="review-title">{values.title}</h3><p>{values.description}</p>
        <dl className="review-grid">{[['Host', 'host_organization'], ['Host type', 'host_type'], ['University', 'university_name'], ['Format', 'event_mode'], ['Location', 'location'], ['Registration deadline', 'registration_deadline'], ['Event start', 'event_start_date'], ['Event end', 'event_end_date'], ['Eligibility', 'eligibility']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{values[key] || 'Not provided'}</dd></div>)}</dl>
        <p className="preview-notice">Your submission will be saved as Pending Review. It will stay out of public Explore until an administrator approves it.</p>
        {notice && <Notice error>{notice}</Notice>}<div className="form-actions"><button className="button-secondary" disabled={busy} onClick={() => setStage('edit')}>Edit details</button>
          <button className="button-primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Submitting…' : 'Submit for review'}<Icon name="checkcircle2" className="w-4 h-4" /></button></div>
      </Panel>}
      {stage === 'complete' && <div className="completion-card content-panel"><div className="completion-icon"><Icon name="checkcircle2" className="w-10 h-10" /></div><h2>{savedSubmission?.title}</h2><p>{notice}</p>
        <p><strong>Current status: {savedSubmission?.submission_status}</strong></p>{savedSubmission?.review_notes && <Notice error>Administrator note: {savedSubmission.review_notes}</Notice>}
        <div className="form-actions"><Link className="button-primary" to="/workspace?role=organizer&tab=competitions">Go to My Competitions</Link><Link className="button-secondary" to="/competitions">Explore published competitions</Link></div>
      </div>}
    </div><aside className="detail-sidebar"><div className="registration-card"><span className="eyebrow">MAKE IT STAND OUT</span><h2>Great challenges<br /><span className="gradient-text-hero">start with clarity.</span></h2>
      <ul className="check-list"><li>Identify the host separately from your organizer account.</li><li>Set the registration deadline and event times.</li><li>Only an administrator can approve public publication.</li></ul>
    </div><div className="sidebar-tip"><Icon name="shieldcheck" className="w-5 h-5" /><p>Drafts and submissions are saved to your Talent Square account.</p></div></aside></div>
  </>;
}
