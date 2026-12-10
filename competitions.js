'use strict';

const { requireRole, requirePermissions } = require('./accounts');
const { fail, field, notFound, now, date, parse, pick, expectFields, string, choice, boolean, dateTime,
  listOfText, paginate, calendar, calendarDate } = require('./http');

const { literalSearch } = require('./db');
const { notifyAccounts } = require('./notifications');

const table = 'competitions_competition';
const organizerListing = { submission_source: 'organizer', organizer_id: { $ne: null } };
const publicListing = { ...organizerListing, submission_status: 'published' };
const isPublicListing = row => row.submission_source === 'organizer' && row.organizer_id != null && row.submission_status === 'published';
const categories = ['competitive-programming', 'hackathon', 'datathon', 'ai-ml', 'cybersecurity', 'web-development',
  'app-development', 'game-development', 'project-showcase', 'robotics-iot', 'ict-olympiad', 'other-cse'];
const hosts = ['university', 'outside_university'];
const modes = ['online', 'in_person', 'hybrid'];
const statuses = { draft: 'Draft', pending_review: 'Pending Review', published: 'Published', rejected: 'Rejected' };
const editable = row => ['draft', 'rejected'].includes(row.submission_status);
const dateFields = ['event_start_date', 'event_end_date', 'registration_deadline'];
const editDefaults = { title: '', description: '', host_organization: '', host_type: '', university_name: '',
  institution_affiliation: '', competition_category: '', event_mode: '', location: '', event_start_date: null,
  event_end_date: null, registration_deadline: null, eligibility: '',
  team_size: '', prize_pool: '', registration_fee: null, registration_fee_currency: 'BDT', tags: '[]' };
const manualRegistration = { registration_mode: 'internal', registration_url: '', source_url: '' };
const textLengths = { title: 180, host_organization: 200, university_name: 200, institution_affiliation: 200,
  location: 200, team_size: 100, prize_pool: 120, description: 20000, eligibility: 20000 };
const blankCompetition = () => ({ ...editDefaults, ...manualRegistration, organizer_name: '', department: 'computer_science_engineering',
  source_name: '', external_identifier: '', duplicate_reference: '', review_notes: '', imported_at: null,
  created_at: now(), updated_at: now(), published_at: null, submitted_at: null, reviewed_at: null,
  submission_status: 'draft', submission_source: 'organizer', organizer_id: null, reviewed_by_id: null });

function registrationStatus(row, time = now()) {
  const start = date(row.event_start_date);
  const end = date(row.event_end_date);
  const deadline = date(row.registration_deadline);
  if (start && start <= time && end && end > time) return 'In progress';
  if (start && start < time) return 'Completed';
  if (deadline && deadline < time) return 'Registration Closed';
  return deadline ? 'Registration Open' : 'Status not provided';
}

function serialize(_db, row, privateView = false) {
  const result = pick(row, ['id', 'title', 'description', 'host_organization', 'host_type', 'university_name',
    'institution_affiliation', 'location', 'registration_url', 'source_url', 'submission_source', 'source_name',
    'eligibility', 'team_size', 'prize_pool', 'registration_fee_currency', 'registration_mode']);
  for (const name of [...dateFields, 'imported_at', 'published_at']) result[name] = date(row[name]);
  result.organizer = row.organizer_name;
  result.category = row.competition_category;
  result.mode = row.event_mode;
  result.tags = parse(row.tags);
  result.registration_fee = row.registration_fee === null ? null : Number(row.registration_fee).toFixed(2);
  result.registration_status = registrationStatus(row);
  result.source_freshness = [];
  result.source_checked_at = null;
  if (privateView) Object.assign(result, { submission_status: statuses[row.submission_status],
    submitted_at: date(row.submitted_at), reviewed_at: date(row.reviewed_at), review_notes: row.review_notes, editable: editable(row) });
  return result;
}

async function find(db, id, filter = {}) {
  const row = await db.get(table, { ...filter, id: Number(id) });
  if (!row) notFound();
  return row;
}

function validateReview(row) {
  const required = ['title', 'description', 'organizer_name', 'host_organization', 'host_type',
    'competition_category', 'event_mode', 'location', 'event_start_date', 'registration_deadline', 'eligibility'];
  if (row.registration_mode !== 'internal') required.push('registration_url');
  if (row.host_type === 'university') required.push('university_name');
  const errors = Object.fromEntries(required.filter(name => !row[name]).map(name => [name, ['This field is required before submission.']]));
  if (Object.keys(errors).length) fail(400, errors);
}

function applyFields(body, current) {
  expectFields(body, [...Object.keys(editDefaults), 'save_as_draft', 'submit_for_review']);
  const result = {};
  const choices = { competition_category: ['', ...categories], host_type: ['', ...hosts], event_mode: ['', ...modes] };
  for (const [name, value] of Object.entries(body)) {
    if (['save_as_draft', 'submit_for_review'].includes(name)) boolean(name, value);
    else if (dateFields.includes(name)) result[name] = dateTime(name, value);
    else if (choices[name]) result[name] = choice(name, value, choices[name]);
    else if (name === 'tags') result.tags = JSON.stringify(listOfText(name, value, { length: 40 }));
    else if (name === 'registration_fee') {
      if (value !== null && !['number', 'string'].includes(typeof value) ||
          value !== null && !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(value))) field(name, 'Enter a nonnegative fee with up to two decimal places.');
      result[name] = value === null ? null : Number(value);
    } else if (name === 'registration_fee_currency') {
      if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) field(name, 'Enter a three-letter uppercase currency code.');
      result[name] = value;
    } else result[name] = string(name, value, { max: textLengths[name] });
  }
  const event = { ...current, ...result };
  const start = date(event.event_start_date);
  if (start && event.event_end_date && date(event.event_end_date) < start) field('event_end_date', 'End must be on or after the start.');
  if (start && event.registration_deadline && date(event.registration_deadline) > start) field('registration_deadline', 'Deadline must be on or before the start.');
  return result;
}

async function publicList(ctx) {
  const query = ctx.url.searchParams;
  const filter = { ...publicListing };
  const search = string('search', query.get('search') || '', { max: 200 });
  if (search) {
    const fields = ['title', 'description', 'organizer_name', 'host_organization', 'university_name',
      'institution_affiliation', 'competition_category', 'tags'];
    const term = literalSearch(search);
    filter.$or = fields.map(name => ({ [name]: term }));
  }
  const choices = { category: categories, host_type: hosts, event_mode: modes };
  for (const [name, valid] of Object.entries(choices)) {
    if (query.get(name)) filter[name === 'category' ? 'competition_category' : name] = choice(name, query.get(name), valid);
  }
  if (query.get('university')) filter.university_name = literalSearch(query.get('university').trim(), true);
  const fees = { free: 0, paid: { $gt: 0 }, unknown: null };
  if (query.get('registration_fee') && query.get('registration_fee') !== 'all') {
    filter.registration_fee = fees[choice('registration_fee', query.get('registration_fee'), Object.keys(fees))];
  }
  const registration = query.get('registration_status');
  if (registration) {
    const time = now();
    const future = { $gte: time };
    const registrations = {
      'Registration Open': { registration_deadline: future, event_start_date: future },
      'Registration Closed': { registration_deadline: { $lt: time }, event_start_date: future },
      Completed: { $or: [{ event_end_date: { $lte: time } }, { event_end_date: null, event_start_date: { $lt: time } }] },
      'In progress': { event_start_date: { $lte: time }, event_end_date: { $gt: time } },
      'Status not provided': { registration_deadline: null, event_start_date: future },
      Upcoming: { event_start_date: future }
    };
    filter.$and = [registrations[choice('registration_status', registration, Object.keys(registrations))]];
  }
  const localDate = calendar(query.get('timezone') || 'UTC');
  const ordering = { deadline: { registration_deadline: 1 }, event_date: { event_start_date: 1 },
    recent: { published_at: -1 }, title: { title: 1 } };
  const order = choice('ordering', query.get('ordering') || 'deadline', Object.keys(ordering));
  const options = { sort: { ...ordering[order], id: 1 } };
  if (order === 'title') options.collation = { locale: 'en', strength: 2 };
  const exact = query.get('competition_date') && calendarDate('competition_date', query.get('competition_date'));
  const from = query.get('date_from') && calendarDate('date_from', query.get('date_from'));
  const to = query.get('date_to') && calendarDate('date_to', query.get('date_to'));
  const rows = (await ctx.db.all(table, filter, options))
    .filter(row => {
      if (!exact && !from && !to) return true;
      const value = localDate(row.event_start_date);
      return value && (!exact || value === exact) && (!from || value >= from) && (!to || value <= to);
    });
  const result = await paginate(ctx, rows, row => serialize(ctx.db, row));
  result.universities = (await ctx.db.distinct(table, 'university_name',
    { ...publicListing, host_type: 'university', university_name: { $ne: '' } })).sort();
  return ctx.send(200, result);
}

async function save(ctx, id) {
  const profile = await requireRole(ctx, 'organizer');
  const body = await ctx.body();
  const row = await ctx.db.transaction(async db => {
    const current = id ? await find(db, id, { ...organizerListing, organizer_id: ctx.user.id }) : blankCompetition();
    if (id && !editable(current)) fail(409, 'Only draft or rejected competitions can be edited.');
    const submit = id ? body.submit_for_review === true : body.save_as_draft !== true;
    const changes = { ...applyFields(body, current), ...manualRegistration, organizer_name: profile.organization_name, organizer_id: ctx.user.id,
      submission_status: submit ? 'pending_review' : 'draft', submitted_at: submit ? now() : null,
      reviewed_at: null, reviewed_by_id: null, review_notes: '', published_at: null, updated_at: now() };
    if (submit) validateReview({ ...current, ...changes });
    if (id) await db.update(table, id, changes);
    const savedId = id || await db.insert(table, { ...current, ...changes });
    if (submit) await notifyAccounts(db, [ctx.user.id], {
      title: 'Competition submitted for review', message: changes.title ?? current.title,
      href: '/workspace?role=organizer&tab=competitions'
    }, changes.submitted_at);
    return find(db, savedId);
  });
  return ctx.send(ctx.method === 'POST' ? 201 : 200, serialize(ctx.db, row, true));
}

function reviewAccess(ctx) { return requirePermissions(ctx, 'competitions', ['change_competition', 'review_competition']); }

function routes(add) {
  add('GET', '/api/competitions', publicList);
  add('GET', /^\/api\/competitions\/(\d+)$/, async (ctx, id) => ctx.send(200, serialize(ctx.db, await find(ctx.db, id, publicListing))));
  add('POST', '/api/competitions', save);
  add('GET', '/api/organizer/competitions', async ctx => {
    await requireRole(ctx, 'organizer');
    const rows = await ctx.db.all(table, { ...organizerListing, organizer_id: ctx.user.id }, { sort: { created_at: -1, id: -1 } });
    return ctx.send(200, await paginate(ctx, rows, row => serialize(ctx.db, row, true)));
  });
  add('GET', /^\/api\/organizer\/competitions\/(\d+)$/, async (ctx, id) => {
    await requireRole(ctx, 'organizer');
    return ctx.send(200, serialize(ctx.db, await find(ctx.db, id, { ...organizerListing, organizer_id: ctx.user.id }), true));
  });
  add('PATCH', /^\/api\/organizer\/competitions\/(\d+)$/, save);
  add('GET', '/api/competition-review', async ctx => {
    await reviewAccess(ctx);
    const state = choice('status', ctx.url.searchParams.get('status') || 'pending_review', ['all', ...Object.keys(statuses)]);
    const filter = state === 'all' ? organizerListing : { ...organizerListing, submission_status: state };
    const rows = await ctx.db.all(table, filter, { sort: { submitted_at: -1, id: -1 } });
    return ctx.send(200, await paginate(ctx, rows, row => serialize(ctx.db, row, true)));
  });
  add('PATCH', /^\/api\/competition-review\/(\d+)$/, async (ctx, id) => {
    await reviewAccess(ctx);
    const body = await ctx.body();
    expectFields(body, ['action', 'note']);
    const action = choice('action', body.action, ['approve', 'reject']);
    const note = string('note', body.note ?? '', { required: action === 'reject' });
    const row = await ctx.db.transaction(async db => {
      const current = await find(db, id, organizerListing);
      if (current.submission_status !== 'pending_review') fail(409, 'This submission is no longer pending review.');
      if (action === 'approve') validateReview(current);
      const time = now();
      await db.update(table, id, { submission_status: action === 'approve' ? 'published' : 'rejected',
        published_at: action === 'approve' ? time : null, reviewed_at: time, updated_at: time,
        review_notes: note, reviewed_by_id: ctx.user.id });
      await notifyAccounts(db, [current.organizer_id], {
        title: action === 'approve' ? 'Competition approved and published' : 'Competition needs changes',
        message: current.title + (note ? '\nStaff note: ' + note : ''),
        href: '/workspace?role=organizer&tab=competitions'
      }, time);
      return find(db, id);
    });
    return ctx.send(200, serialize(ctx.db, row, true));
  });
}

module.exports = { routes, table, find, serialize, blankCompetition, categories, hosts, modes, publicListing, isPublicListing };
