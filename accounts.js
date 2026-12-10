'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { bytes, fail, field, notFound, now, parse, expectFields, choice, boolean, string, webUrl, listOfText } = require('./http');

const derive = promisify(crypto.pbkdf2);
const iterations = 1200000;
const sessionAge = 14 * 24 * 60 * 60;
const token = () => crypto.randomBytes(32).toString('base64url');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const roleTypes = ['participant', 'organizer', 'recruiter'];
const employment = ['University Student', 'College Student', 'School Student', 'Working Professional', 'Unemployed / Not Currently Studying'];
const organizerTypes = ['University', 'College', 'School', 'Company / Corporate Organization', 'Community Organization', 'Individual Organizer'];
const availability = ['Jobs', 'Internships', 'Freelance', 'Not Currently Available'];
const privacy = { is_public: 0, show_email: 0, show_phone: 0, contact_phone: '' };
const profileDefaults = {
  participant: { full_name: '', current_status: '', institution_name: '', github_url: '', linkedin_url: '',
    bio: '', skills: '[]', education_info: '', work_experience: '', availability_preferences: '[]',
    achievements: '', atcoder_handle: '', codeforces_handle: '', department: '', graduation_year: null, portfolio_url: '', ...privacy },
  organizer: { organization_name: '', organizer_type: '', is_affiliated: 0, institution_name: '',
    department: '', club_organization_name: '', website_url: '', description: '', contact_name: '', bio: '', ...privacy },
  recruiter: { recruiter_name: '', company_name: '', company_website: '', company_description: '',
    recruiter_designation: '', hiring_interests: '[]', linkedin_url: '', bio: '', ...privacy }
};
const displayFields = { participant: 'full_name', organizer: 'organization_name', recruiter: 'recruiter_name' };
const jsonFields = ['skills', 'availability_preferences', 'hiring_interests'];
const booleanFields = ['is_affiliated', 'is_public', 'show_email', 'show_phone'];
const profileTable = role => `accounts_${role}profile`;
const accountProfile = (db, user) => db.get(profileTable(user.role), { user_id: user.id });
const userByEmail = (db, email) => db.get('accounts_user', { email_key: email });

function secretEqual(first, second) {
  if (!first || !second) return false;
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function encodePassword(password) {
  const salt = token();
  const hash = await derive(password, salt, iterations, 32, 'sha256');
  return `pbkdf2_sha256$${iterations}$${salt}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [algorithm, rounds, salt, expected] = (stored || '').split('$');
  const count = Number(rounds);
  const valid = algorithm === 'pbkdf2_sha256' && Number.isSafeInteger(count) &&
    count >= 1 && count <= 2500000 && Boolean(salt && expected);
  const result = await derive(password, valid ? salt : 'talent-square-invalid-credentials', valid ? count : iterations, 32, 'sha256');
  return valid && secretEqual(result.toString('base64'), expected);
}

function emailAddress(value) {
  const email = string('email', value, { max: 254, required: true }).toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) field('email', 'Enter a valid email address.');
  return email;
}

function validatePassword(name, value, email) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 1024 || /^\d+$/.test(value)
      || value.toLowerCase() === email.split('@')[0] || /^(password|qwerty|letmein)\d*$/i.test(value)) {
    field(name, 'Use at least 8 characters and choose a password that is hard to guess.');
  }
}

function profileValues(role, current, body) {
  const defaults = profileDefaults[role];
  expectFields(body, Object.keys(defaults));
  const values = { ...defaults };
  for (const name of Object.keys(values)) {
    if (current && Object.hasOwn(current, name)) values[name] = current[name];
    if (!Object.hasOwn(body, name)) continue;
    const value = body[name];
    if (booleanFields.includes(name)) values[name] = boolean(name, value);
    else if (jsonFields.includes(name)) {
      const items = listOfText(name, value, { max: name === 'hiring_interests' ? 30 : 20, length: 60 });
      if (name === 'availability_preferences') {
        if (items.length !== value.length || items.some(item => !availability.includes(item)) ||
            (items.includes('Not Currently Available') && items.length !== 1)) field(name, 'Choose compatible availability preferences.');
      }
      values[name] = JSON.stringify(items);
    } else if (name === 'graduation_year') {
      if (value !== null && (!Number.isInteger(value) || value < 1900 || value > 2100)) field(name, 'Enter a year from 1900 to 2100.');
      values[name] = value;
    } else if (name.endsWith('_url') || name === 'company_website') {
      values[name] = webUrl(name, value, 200);
      const domain = name === 'github_url' ? 'github.com' : name === 'linkedin_url' && role === 'participant' ? 'linkedin.com' : '';
      if (domain && values[name]) {
        const url = new URL(values[name]);
        if (![domain, 'www.' + domain].includes(url.hostname) || url.pathname === '/') field(name, `Enter a profile URL on ${domain}.`);
      }
    } else {
      const max = {
        organization_name: 200, company_name: 200, institution_name: 200, club_organization_name: 200,
        codeforces_handle: 24, atcoder_handle: 32, contact_phone: 40
      }[name] || (['bio', 'description', 'achievements', 'education_info', 'work_experience', 'company_description'].includes(name) ? 5000 : 150);
      values[name] = string(name, value, { max });
    }
  }
  for (const name of role === 'recruiter' ? ['recruiter_name', 'company_name'] : [displayFields[role]]) {
    string(name, values[name], { required: true });
  }
  if (role === 'participant' && values.current_status) {
    choice('current_status', values.current_status, employment);
    if (values.current_status !== employment.at(-1) && !values.institution_name) field('institution_name', 'Enter your institution or workplace.');
  }
  if (role === 'organizer') {
    choice('organizer_type', values.organizer_type, organizerTypes);
    if (values.is_affiliated && !values.institution_name) field('institution_name', 'Enter the affiliated institution name.');
  }
  return values;
}

async function hasPermissions(db, user, app, codenames) {
  if (!user?.is_staff || !user.is_active) return false;
  if (user.is_superuser) return true;
  const types = await db.distinct('django_content_type', 'id', { app_label: app });
  const groups = await db.distinct('accounts_user_groups', 'group_id', { user_id: user.id });
  const direct = await db.distinct('accounts_user_user_permissions', 'permission_id', { user_id: user.id });
  const inherited = await db.distinct('auth_group_permissions', 'permission_id', { group_id: { $in: groups } });
  const granted = await db.distinct('auth_permission', 'codename', {
    content_type_id: { $in: types }, id: { $in: [...direct, ...inherited] }, codename: { $in: codenames }
  });
  return codenames.every(name => granted.includes(name));
}

async function requireRole(ctx, role) {
  if (!ctx.user) fail(401, 'Authentication required.');
  const profile = ctx.user.role === role && await accountProfile(ctx.db, ctx.user);
  if (!profile) fail(403, `A signed-in ${role} account is required.`);
  return profile;
}

async function requirePermissions(ctx, app, codenames) {
  if (!ctx.user) fail(401, 'Authentication required.');
  if (!await hasPermissions(ctx.db, ctx.user, app, codenames)) fail(403, 'This operation requires a staff account with review permissions.');
}

async function ownerProfile(db, user, profile) {
  if (!profile) return null;
  const result = {};
  for (const name of Object.keys(profileDefaults[user.role])) {
    const value = profile[name] ?? profileDefaults[user.role][name];
    result[name] = jsonFields.includes(name) ? parse(value) : booleanFields.includes(name) ? Boolean(value) : value;
  }
  const images = await db.all('accounts_profileimage', { user_id: user.id }, { projection: { kind: 1, updated_at: 1 } });
  for (const kind of ['photo', 'company_logo']) {
    const image = images.find(item => item.kind === kind);
    result[kind + '_url'] = image ? `/api/profiles/${user.id}/images/${kind}/?v=${encodeURIComponent(image.updated_at)}` : '';
  }
  return result;
}

async function account(db, user, includeProfile = true) {
  const profile = await accountProfile(db, user);
  const result = { id: user.id, email: user.email, role: user.role, authenticated: true,
    profile_setup_pending: user.profile_setup_pending === true,
    display_name: profile?.[displayFields[user.role]] || [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username };
  if (includeProfile) {
    result.is_staff = Boolean(user.is_staff);
    result.profile = await ownerProfile(db, user, profile);
    result.can_review_competitions = await hasPermissions(db, user, 'competitions', ['change_competition', 'review_competition']);
    result.can_review_fairs = await hasPermissions(db, user, 'jobfairs', ['change_jobfair', 'review_jobfair']);
  }
  return result;
}

function getCookies(request) {
  const cookies = new Map();
  for (const item of (request.headers.cookie || '').split(';')) {
    const [name, value] = item.trim().split('=');
    if (name && value && /^[A-Za-z0-9_-]{43}$/.test(value)) cookies.set(name, value);
  }
  return cookies;
}

function cookie(ctx, name, value, maxAge) {
  const sameSite = name === 'ts_session' ? 'Lax' : 'Strict';
  ctx.res.appendHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}`);
}

async function authenticatedUser(db, cookies) {
  const key = cookies.get('ts_session');
  if (!key) return null;
  const session = await db.get('node_sessions', { token_hash: digest(key), expires_at: { $gt: new Date() } });
  return session ? db.get('accounts_user', { id: session.user_id, is_active: 1 }) : null;
}

function checkCsrf(ctx) {
  const origin = ctx.req.headers.origin;
  if ((origin && origin !== ctx.url.origin) ||
      !secretEqual(ctx.cookies.get('ts_csrf'), ctx.req.headers['x-csrftoken'])) {
    fail(403, 'The request could not be verified. Refresh and try again.');
  }
}

async function clearSession(ctx, db = ctx.db) {
  const old = ctx.cookies.get('ts_session');
  if (old) await db.remove('node_sessions', { token_hash: digest(old) });
}

async function beginSession(ctx, user) {
  const key = token();
  await ctx.db.transaction(async db => {
    const updated = await db.updateOne('accounts_user', { id: user.id, is_active: 1, password: user.password }, { last_login: now() });
    if (!updated.matchedCount) fail(401, 'Invalid email or password.');
    await clearSession(ctx, db);
    await db.insert('node_sessions', { token_hash: digest(key), user_id: user.id, expires_at: new Date(Date.now() + sessionAge * 1000) });
  });
  cookie(ctx, 'ts_session', key, sessionAge);
  cookie(ctx, 'ts_csrf', token(), sessionAge);
}

const attempts = new Map();
function takeAttempt(ctx, name, limit, key = '') {
  const time = Date.now();
  if (attempts.size > 1000) {
    for (const [id, value] of attempts) if (value.expires <= time) attempts.delete(id);
    if (attempts.size > 10000) fail(429, 'Too many requests. Try again later.');
  }
  const id = digest(`${name}|${ctx.req.socket.remoteAddress}|${key}`);
  let value = attempts.get(id);
  if (!value || value.expires <= time) {
    value = { count: 0, expires: time + 15 * 60 * 1000 };
    attempts.set(id, value);
  }
  if (++value.count > limit) fail(429, 'Too many attempts. Try again in 15 minutes.');
  return () => attempts.delete(id);
}

async function register(ctx) {
  takeAttempt(ctx, 'signup', 20);
  const input = await ctx.body();
  expectFields(input, ['name', 'email', 'password']);
  const { name: rawName, email: rawEmail, password } = input;
  const role = choice('role', ctx.url.searchParams.get('role') ?? 'participant', roleTypes);
  const name = string('name', rawName, { max: 150, required: true });
  const email = emailAddress(rawEmail);
  validatePassword('password', password, email);
  if (await userByEmail(ctx.db, email)) field('email', 'An account with this email already exists.');
  const encoded = await encodePassword(password);
  let user;
  try {
    const values = { password: encoded, is_superuser: 0, username: 'user_' + token(),
      first_name: name, last_name: '', is_staff: 0, is_active: 1, date_joined: now(),
      role, email, last_login: null, profile_setup_pending: true };
    const id = await ctx.db.insert('accounts_user', values);
    user = { ...values, id };
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email_key) field('email', 'An account with this email already exists.');
    throw error;
  }
  await beginSession(ctx, user);
  return ctx.send(201, { detail: 'Account created. You are now signed in.', ...await account(ctx.db, user, false) });
}

async function login(ctx) {
  const { email, password } = await ctx.body();
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 1024) {
    fail(401, 'Invalid email or password.');
  }
  const normalized = email.trim().toLowerCase();
  takeAttempt(ctx, 'login-ip', 80);
  const reset = takeAttempt(ctx, 'login-account', 5, normalized);
  const user = await userByEmail(ctx.db, normalized);
  if (!await verifyPassword(password, user?.password) || !user.is_active) fail(401, 'Invalid email or password.');
  const latest = await userByEmail(ctx.db, normalized);
  if (!latest?.is_active || latest.password !== user.password) fail(401, 'Invalid email or password.');
  reset();
  await beginSession(ctx, latest);
  return ctx.send(200, await account(ctx.db, latest, false));
}

async function forgotPassword(ctx) {
  const { email: raw } = await ctx.body();
  const email = emailAddress(raw);
  takeAttempt(ctx, 'reset-ip', 12);
  takeAttempt(ctx, 'reset-account', 4, email);
  const user = await userByEmail(ctx.db, email);
  if (user?.is_active && user.password.startsWith('pbkdf2_sha256$')) {
    const code = token();
    const expires = new Date(Date.now() + 3600000);
    await ctx.db.insert('node_password_resets', { token_hash: digest(code), user_id: user.id, expires_at: expires });
    const uid = Buffer.from(String(user.id)).toString('base64url');
    const link = new URL('/login', ctx.url.origin);
    link.search = new URLSearchParams({ view: 'reset', uid, token: code });
    try {
      await ctx.mailer.deliver({ to: user.email, subject: 'Reset your Talent Square password',
        text: `${link.href}\n\nThis link expires after one hour and can be used once.\n` });
    } catch {
      await ctx.db.remove('node_password_resets', { token_hash: digest(code) });
      console.error('Password recovery could not deliver the message.');
    }
  }
  return ctx.send(200, { detail: 'If an active account matches that email, password reset instructions have been prepared.', delivery_mode: ctx.mailer.mode });
}

async function resetPassword(ctx) {
  takeAttempt(ctx, 'confirm-ip', 30);
  const body = await ctx.body();
  expectFields(body, ['uid', 'token', 'new_password', 'confirm_password']);
  const invalid = () => fail(400, 'This password reset link is invalid or has expired.');
  if (typeof body.uid !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.token || '') || body.uid.length > 24) invalid();
  const id = Number(Buffer.from(body.uid, 'base64url').toString('utf8'));
  if (!Number.isSafeInteger(id) || id < 1) invalid();
  const hash = digest(body.token);
  const find = async db => {
    const reset = await db.get('node_password_resets', { token_hash: hash, user_id: id, expires_at: { $gt: new Date() } });
    return reset && db.get('accounts_user', { id, is_active: 1 });
  };
  const user = await find(ctx.db);
  if (!user) invalid();
  validatePassword('new_password', body.new_password, user.email);
  if (body.new_password !== body.confirm_password) field('confirm_password', 'Passwords do not match.');
  const password = await encodePassword(body.new_password);
  await ctx.db.transaction(async db => {
    if ((await find(db))?.password !== user.password) invalid();
    await db.update('accounts_user', id, { password });
    await db.remove('node_password_resets', { user_id: id });
    await db.remove('node_sessions', { user_id: id });
    await clearSession(ctx, db);
  });
  cookie(ctx, 'ts_session', '', 0);
  cookie(ctx, 'ts_csrf', token(), sessionAge);
  return ctx.send(200, { detail: 'Password updated. Log in with your new password.', authenticated: false });
}

async function imageUpload(ctx, kind) {
  const user = ctx.user;
  if (!user) fail(401, 'Authentication required.');
  if (!['photo', 'company_logo'].includes(kind) || kind === 'company_logo' && user.role !== 'recruiter') {
    fail(400, 'Choose a supported image for your account role.');
  }
  await requireRole(ctx, user.role);
  if (ctx.method === 'DELETE') {
    await ctx.db.remove('accounts_profileimage', { user_id: user.id, kind });
  } else {
    let sharp;
    try { sharp = require('sharp'); } catch { fail(503, 'Image uploads are unavailable until the image dependency is installed.'); }
    const contentType = ctx.req.headers['content-type'] || '';
    if (!contentType.startsWith('multipart/form-data;')) field('image', 'Choose one image file.');
    const data = await bytes(ctx.req, 5 * 1024 * 1024 + 8192);
    let form;
    try { form = await new Response(data, { headers: { 'content-type': contentType } }).formData(); }
    catch { field('image', 'Choose one image file.'); }
    const file = form.get('image');
    if ([...form].length !== 1 || !(file instanceof File) || file.size > 5 * 1024 * 1024) field('image', 'Choose one image below 5 MB.');
    let clean;
    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20_000_000 });
      const metadata = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) !== 1) throw new Error('Invalid format');
      clean = await image.rotate().resize(512, 512, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    } catch { field('image', 'Choose a readable still JPEG, PNG or WebP image below 20 million pixels.'); }
    await ctx.db.transaction(async db => {
      const values = { content: clean, updated_at: now() };
      const filter = { user_id: user.id, kind };
      const result = await db.updateOne('accounts_profileimage', filter, values);
      if (!result.matchedCount) await db.insert('accounts_profileimage', { ...filter, ...values });
    });
  }
  return ctx.send(200, await account(ctx.db, user));
}

function routes(add) {
  add('GET', '/api/auth/csrf', ctx => {
    const value = ctx.cookies.get('ts_csrf') || token();
    cookie(ctx, 'ts_csrf', value, sessionAge);
    return ctx.send(200, { csrfToken: value });
  });
  add('POST', '/api/auth/register', register);
  add('POST', '/api/auth/login', login);
  add('GET', '/api/auth/me', async ctx => {
    if (!ctx.user) fail(401, { authenticated: false, detail: 'Authentication required.' });
    return ctx.send(200, await account(ctx.db, ctx.user));
  });
  add('POST', '/api/auth/logout', async ctx => {
    await clearSession(ctx);
    cookie(ctx, 'ts_session', '', 0);
    cookie(ctx, 'ts_csrf', token(), sessionAge);
    return ctx.send(200, { detail: 'You have been logged out.', authenticated: false });
  });
  const saveProfile = async ctx => {
    const user = ctx.user;
    if (!user) fail(401, 'Authentication required.');
    const { role: requestedRole, ...input } = await ctx.body();
    const updated = await ctx.db.transaction(async db => {
      const fresh = await db.get('accounts_user', { id: user.id, is_active: 1 });
      if (!fresh) fail(401, 'Authentication required.');
      const role = requestedRole === undefined ? fresh.role : choice('role', requestedRole, roleTypes);
      if (role !== fresh.role && fresh.profile_setup_pending !== true) field('role', 'Your profile role has already been set.');
      const current = await accountProfile(db, { ...fresh, role });
      const personalName = role === 'organizer' ? 'contact_name' : displayFields[role];
      const details = fresh.profile_setup_pending === true ? { [personalName]: fresh.first_name, ...input } : input;
      const values = profileValues(role, current, details);
      if (fresh.profile_setup_pending === true) {
        await db.update('accounts_user', fresh.id, { role, profile_setup_pending: false });
      }
      if (current) await db.update(profileTable(role), current.id, values);
      else await db.insert(profileTable(role), { ...values, user_id: fresh.id });
      return { ...fresh, role, profile_setup_pending: false };
    });
    return ctx.send(200, await account(ctx.db, updated));
  };
  add('PATCH', '/api/auth/profile', saveProfile);
  add('POST', '/api/auth/profile', saveProfile);
  add('POST', '/api/auth/password/forgot', forgotPassword);
  add('POST', '/api/auth/password/reset', resetPassword);
  add('POST', /^\/api\/auth\/profile\/images\/([a-z_]+)$/, imageUpload);
  add('DELETE', /^\/api\/auth\/profile\/images\/([a-z_]+)$/, imageUpload);
  add('GET', /^\/api\/profiles\/(\d+)$/, async (ctx, id) => {
    const user = await ctx.db.get('accounts_user', { id: Number(id), is_active: 1 });
    const row = user && await accountProfile(ctx.db, user);
    if (!row?.is_public) notFound();
    const profile = await ownerProfile(ctx.db, user, row);
    for (const key of ['is_public', 'show_email', 'show_phone', 'contact_phone', 'availability_preferences']) delete profile[key];
    if (row.show_email) profile.email = user.email;
    if (row.show_phone && row.contact_phone) profile.contact_phone = row.contact_phone;
    const result = { id: user.id, role: user.role, display_name: (await account(ctx.db, user, false)).display_name, profile };
    if (user.role === 'organizer') {
      result.competitions = await ctx.db.all('competitions_competition', { organizer_id: user.id, submission_source: 'organizer', submission_status: 'published' },
        { projection: { id: 1, title: 1, event_start_date: 1 }, sort: { published_at: -1 }, limit: 30 });
    }
    return ctx.send(200, result);
  });
  add('GET', /^\/api\/profiles\/(\d+)\/images\/(photo|company_logo)$/, async (ctx, id, kind) => {
    const user = await ctx.db.get('accounts_user', { id: Number(id), is_active: 1 });
    const profile = user && await accountProfile(ctx.db, user);
    if (!profile || (!profile.is_public && ctx.user?.id !== user.id)) notFound();
    const row = await ctx.db.get('accounts_profileimage', { user_id: user.id, kind }, { content: 1 });
    if (!row) notFound();
    ctx.res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': row.content.length });
    ctx.res.end(ctx.method === 'HEAD' ? undefined : row.content);
  });
}

module.exports = { routes, getCookies, authenticatedUser, checkCsrf, requireRole, requirePermissions, hasPermissions };
