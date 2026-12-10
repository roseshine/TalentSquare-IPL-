import { useState } from 'react';

import { Icon } from './Icon.jsx';
import { Link } from './navigation.jsx';

export function Breadcrumb({ parent, label }) {
  return <nav aria-label="Breadcrumb" className="breadcrumb">
    <Link to="/">Home</Link><span aria-hidden="true">/</span>
    {parent && <><Link to={parent.to}>{parent.label}</Link><span aria-hidden="true">/</span></>}
    <span aria-current="page">{label}</span>
  </nav>;
}
export function PageHeader({ eyebrow, title, accent, description, icon = 'sparkles', parent, children }) {
  return <header className="page-header bg-radial-gradient">
    <div className="page-container">
      <Breadcrumb parent={parent} label={title} />
      <div className="page-header-row">
        <div>
          <span className="eyebrow"><Icon name={icon} className="w-4 h-4" />{eyebrow}</span>
          <h1>{title} {accent && <span className="gradient-text-hero">{accent}</span>}</h1>
          <p className="page-description">{description}</p>
        </div>
        {children}
      </div>
    </div>
  </header>;
}
export function Notice({ children, error = false }) {
  return <div className={'notice ' + (error ? 'notice-error' : '')} role={error ? 'alert' : 'status'}>
    <Icon name={error ? 'info' : 'checkcircle2'} className="w-5 h-5" /><div>{children}</div>
  </div>;
}
export function EmptyState({ title, text, onReset }) {
  return <div className="empty-state"><Icon name="search" className="w-9 h-9" /><h2>{title}</h2><p>{text}</p>
    {onReset && <button className="button-secondary" onClick={onReset}>Clear filters</button>}</div>;
}
export function InfoRow({ icon, label, value }) {
  return <div className="info-row"><Icon name={icon} className="w-5 h-5" /><div><span>{label}</span><strong>{value}</strong></div></div>;
}
export function Panel({ title, children, icon }) {
  return <section className="content-panel">{title && <h2>{icon && <Icon name={icon} className="w-5 h-5" />}{title}</h2>}{children}</section>;
}
export function Field({ label, name, type = 'text', value, onChange, error, options, hint, required = true, ...props }) {
  const [visible, setVisible] = useState(false);
  const id = 'field-' + name;
  const common = { id, name, value, onChange, required, 'aria-invalid': !!error,
    'aria-describedby': error ? id + '-error' : hint ? id + '-hint' : undefined,
    className: 'form-input' + (error ? ' has-error' : '') };
  return <div className="field">
    <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    <div className={type === 'password' ? 'password-field' : ''}>
      {options ? <select {...common} {...props}><option value="">Select an option</option>
        {options.map(o => <option key={typeof o === 'string' ? o : o.value} value={typeof o === 'string' ? o : o.value}>{typeof o === 'string' ? o : o.label}</option>)}</select> :
        type === 'textarea' ? <textarea {...common} rows={5} {...props} /> :
          <input {...common} type={type === 'password' && visible ? 'text' : type} {...props} />}
      {type === 'password' && <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(!visible)}>
        <Icon name={visible ? 'eyehide' : 'eye'} className="w-5 h-5" /></button>}
    </div>
    {error ? <p className="field-error" id={id + '-error'}>{error}</p> : hint && <p className="field-hint" id={id + '-hint'}>{hint}</p>}
  </div>;
}
export function formErrors(form) {
  const errors = {};
  Array.from(form.elements).forEach(el => {
    if (el.name && el.willValidate && (!el.validity.valid || (el.required && !el.value.trim()))) {
      errors[el.name] = el.validity.valueMissing || (el.required && !el.value.trim()) ? 'Please complete this field.' :
        el.validity.typeMismatch ? 'Please enter a valid ' + (el.type === 'email' ? 'email address.' : 'website URL, including https://.') :
        el.validity.tooShort ? 'Please use at least ' + el.minLength + ' characters.' : el.validationMessage;
    }
  });
  return errors;
}
export function focusError(form, errors) {
  const first = form.elements.namedItem(Object.keys(errors)[0]);
  first?.focus();
}
