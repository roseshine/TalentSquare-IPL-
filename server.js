/** Talent Square serves the React app and its MongoDB APIs on one origin. */
'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { openDatabase } = require('./node-backend/db');
const { ApiError, fail, json, readJson } = require('./node-backend/http');
const accounts = require('./node-backend/accounts');
const competitions = require('./node-backend/competitions');
const fairs = require('./node-backend/job-fairs');
const activity = require('./node-backend/activity');
const admin = require('./node-backend/admin');
const notifications = require('./node-backend/notifications');
const { createMailer } = require('./node-backend/mail');

const ROOT = __dirname;
const BUILD = path.join(ROOT, 'dist');
const assets = new Map([
  ['/index.html', 'text/html; charset=utf-8'], ['/app.js', 'application/javascript; charset=utf-8'],
  ['/tailwind.css', 'text/css; charset=utf-8'], ['/styles.css', 'text/css; charset=utf-8']
]);
const pages = new Set(['/', '/login', '/signup', '/forgot-password', '/competitions', '/job-fairs', '/rankings',
  '/workspace', '/admin', '/help', '/privacy', '/terms', '/organizer/competitions/new', '/preview/access-denied', '/preview/loading']);

function safePath(raw) {
  if (!raw.startsWith('/') || raw.startsWith('//') || /[\x00-\x1f\x7f]/.test(raw)) return null;
  let value;
  try { value = decodeURIComponent(raw.split('?')[0]); } catch { return null; }
  if (/[\x00-\x1f\x7f\\%]/.test(value) || value.includes('//') || value.split('/').some(p => p === '.' || p === '..')) return null;
  return value;
}

function createServer({
  db,
  outbox = process.env.TALENT_SQUARE_OUTBOX ?? path.join(ROOT, 'backend', '.runtime', 'node-emails')
} = {}) {
  if (!db) throw new Error('Connect to MongoDB before creating the server.');
  const mailer = createMailer(outbox);
  const routes = [];
  const add = (method, route, handler) => routes.push({ method, route, handler });
  for (const feature of [accounts, competitions, fairs, activity, admin, notifications]) feature.routes(add);
  add('GET', '/api/health', async ctx => {
    try { await ctx.db.ping(); }
    catch { fail(503, 'The database is unavailable.'); }
    return ctx.send(200, { status: 'online', service: 'Talent Square', backend: 'Node.js', database: 'MongoDB' });
  });

  const server = http.createServer(async (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    const send = (status, body) => json(res, status, body, req.method);
    try {
      const host = req.headers.host || '';
      if (!/^(127\.0\.0\.1|localhost)(:[0-9]+)?$/i.test(host)) fail(421, 'Use the local Talent Square address.');
      const origin = new URL('http://' + host);
      if (Number(origin.port || 80) !== server.address().port) fail(421, 'Use the local Talent Square address.');
      const pathname = safePath(req.url);
      if (pathname === null) fail(404, 'Not found.');
      const routePath = pathname.replace(/\/$/, '') || '/';
      if (routePath.startsWith('/api/')) {
        const method = req.method === 'HEAD' ? 'GET' : req.method;
        const allowed = [];
        for (const route of routes) {
          const params = typeof route.route === 'string' ? route.route === routePath && [] : route.route.exec(routePath)?.slice(1);
          if (!params) continue;
          if (route.method !== method) {
            allowed.push(route.method);
            if (route.method === 'GET') allowed.push('HEAD');
            continue;
          }
          const cookies = accounts.getCookies(req);
          const ctx = { db, req, res, method: req.method, url: new URL(req.url, origin), cookies,
            user: await accounts.authenticatedUser(db, cookies), send, mailer, body: () => readJson(req) };
          if (method !== 'GET') accounts.checkCsrf(ctx);
          return await route.handler(ctx, ...params);
        }
        if (!allowed.length) fail(404, 'API route not found.');
        res.setHeader('Allow', allowed.join(', '));
        fail(405, 'Method not allowed.');
      }
      if (!['GET', 'HEAD'].includes(req.method)) fail(405, 'Frontend pages are read-only.');
      const isPage = pages.has(routePath) || /^\/(?:(?:competitions|job-fairs)\/[A-Za-z0-9_-]+|profiles\/[0-9]+)$/.test(routePath);
      const asset = isPage ? '/index.html' : pathname;
      if (!assets.has(asset)) fail(404, 'Not found.');
      const directory = ['/app.js', '/tailwind.css'].includes(asset) ? BUILD : ROOT;
      const file = await fs.realpath(path.join(directory, asset.slice(1)));
      if (path.dirname(file) !== directory) fail(404, 'Not found.');
      const content = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': assets.get(asset), 'Content-Length': content.length });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      req.resume();
      if (res.headersSent) return res.destroy();
      if (error instanceof ApiError) return send(error.status, error.body);
      if (error.code === 'ENOENT') return send(404, { detail: 'Not found.' });
      if (error.code === 11000) return send(409, { detail: 'Another update is in progress. Retry shortly.' });
      console.error('Talent Square request failed:', error.code || error.name, error.errcode || '');
      return send(500, { detail: 'The request could not be completed.' });
    }
  });
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  openDatabase().then(db => {
    const server = createServer({ db });
    server.once('close', () => db.close());
    server.once('error', error => {
      console.error('Talent Square could not listen:', error.code || error.name);
      process.exitCode = 1;
      void db.close();
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
    server.listen(port, '127.0.0.1', () => console.log('Talent Square: http://127.0.0.1:' + server.address().port + '/'));
  }).catch(error => {
    console.error('Talent Square could not connect to MongoDB:', error.code || error.name);
    console.error('Check that the configured MongoDB replica set is running.');
    process.exitCode = 1;
  });
}

module.exports = { createServer };
