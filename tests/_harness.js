/**
 * Local Node.js vm harness mirroring Zangetsu's js_bootstrap.dart runtime.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function htmlText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function absUrl(href, base) {
  if (!href) return '';
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith('//')) return 'https:' + href;
  if (!base) return href;
  if (href.startsWith('/')) {
    const m = base.match(/^(https?:\/\/[^/]+)/i);
    return m ? m[1] + href : href;
  }
  return base.replace(/\/$/, '') + '/' + href;
}

function loadProvider(relPath, options = {}) {
  const sourceId = options.sourceId || path.basename(relPath, '.js');
  const settings = options.settings ? { [sourceId]: options.settings } : {};
  const calls = [];

  const mockFetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (typeof options.fetch !== 'function') {
      throw new Error(`Unexpected fetch to ${url}`);
    }
    const raw = await options.fetch(url, opts);
    const status = raw.status ?? 200;
    const body = typeof raw.body === 'string'
      ? raw.body
      : (raw.json !== undefined ? JSON.stringify(raw.json) : '');
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: raw.statusText || '',
      headers: raw.headers || {},
      url: raw.url || url,
      body,
      text: async () => body,
      json: async () => JSON.parse(body || 'null')
    };
  };

  const sandbox = {
    __SOURCE_ID: sourceId,
    __settings: settings,
    fetch: mockFetch,
    extractVideo: options.extractVideo || (async (url) => {
      throw new Error(`No mock extractor for ${url}`);
    }),
    htmlText,
    absUrl,
    setTimeout,
    clearTimeout,
    console: options.console || {
      log() {},
      warn() {},
      error() {},
      info() {},
      debug() {}
    }
  };

  const fullPath = path.isAbsolute(relPath)
    ? relPath
    : path.resolve(__dirname, '..', relPath);
  const code = fs.readFileSync(fullPath, 'utf8');

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: fullPath });

  return { ctx: sandbox, calls };
}

module.exports = { loadProvider, htmlText, absUrl };
