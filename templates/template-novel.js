/**
 * Template Novel (Reading) Provider for Zangetsu (Native JS Runtime)
 *
 * Compatible with Android, Android TV, iOS, tvOS, and Desktop (QuickJS & JSC).
 * Written in ES5-style JS.
 *
 * Note on reading sources in Zangetsu:
 *   - For `type: "novel"`, export `getText(chapterUrl)` returning `{ html, title }`
 *     (or its compat alias `getChapterContent(chapterUrl)`).
 *   - For `type: "manga"`, export `getPages(chapterUrl)` returning
 *     `[{ url, headers? }]` instead of `getText`.
 *   - `getDetail` accepts either `episodes` or `chapters`; `getEpisodes` falls
 *     back to `getChapters` if `getEpisodes` is omitted.
 *
 * TODO: Replace DEFAULT_BASE_URL and endpoint paths below with your own
 * authorized JSON API or catalog.
 */

var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'template-novel';
var DEFAULT_BASE_URL = 'https://novels.example.invalid';
var VERSION = '1.0.0';

function getInfo() {
  return {
    name: 'Template Novel Source',
    lang: 'en',
    baseUrl: _baseUrl(),
    type: 'novel',
    version: VERSION
  };
}

function getSettings() {
  return [
    {
      key: 'baseUrl',
      label: 'API base URL',
      type: 'text',
      default: DEFAULT_BASE_URL
    },
    {
      key: 'apiKey',
      label: 'API key (optional)',
      type: 'text',
      default: ''
    }
  ];
}

function _trim(s) {
  return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
}

function _settings() {
  try {
    var bag = (typeof __settings !== 'undefined' && __settings) ? __settings : {};
    return bag[SOURCE_ID] || {};
  } catch (e) {
    return {};
  }
}

function _baseUrl() {
  var raw = _trim(_settings().baseUrl || DEFAULT_BASE_URL);
  return raw.replace(/\/+$/, '') || DEFAULT_BASE_URL;
}

function _apiGet(path) {
  var h = {
    'Accept': 'application/json',
    'User-Agent': 'ZangetsuProvider/' + VERSION
  };
  var apiKey = _trim(_settings().apiKey || '');
  if (apiKey) h['Authorization'] = 'Bearer ' + apiKey;

  return fetch(_baseUrl() + path, {
    method: 'GET',
    headers: h,
    timeoutMs: 15000
  }).then(function (res) {
    if (!res.ok) {
      throw new Error('Template Novel: HTTP ' + res.status + ' for ' + path);
    }
    try {
      return JSON.parse(res.body || '{}');
    } catch (e) {
      throw new Error('Template Novel: invalid JSON from ' + path);
    }
  });
}

function _mapItem(raw) {
  if (!raw || !raw.id || !raw.title) return null;
  var item = {
    id: String(raw.id),
    title: String(raw.title),
    url: String(raw.url || raw.id),
    type: 'novel',
    sourceId: SOURCE_ID
  };
  if (raw.cover) item.cover = absUrl(String(raw.cover), _baseUrl());
  return item;
}

function _mapItems(list) {
  if (!Array.isArray(list)) return [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var mapped = _mapItem(list[i]);
    if (mapped) out.push(mapped);
  }
  return out;
}

function getHome() {
  return _apiGet('/home').then(function (data) {
    var sections = Array.isArray(data.sections) ? data.sections : [];
    var out = [];
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      if (!sec || !sec.title) continue;
      var items = _mapItems(sec.items);
      if (!items.length) continue;
      var row = { title: String(sec.title), items: items };
      if (sec.id) row.id = String(sec.id);
      out.push(row);
    }
    return out;
  });
}

function popular(opts) {
  var page = parseInt((opts && opts.page) || 1, 10) || 1;
  return _apiGet('/popular?page=' + page).then(function (data) {
    return _mapItems(Array.isArray(data) ? data : data.items);
  });
}

function search(query, page) {
  var q = _trim(query);
  if (!q) return Promise.resolve([]);
  var p = parseInt(page, 10) || 1;
  return _apiGet('/search?q=' + encodeURIComponent(q) + '&page=' + p).then(function (data) {
    return _mapItems(Array.isArray(data) ? data : data.items);
  });
}

function getDetail(url) {
  var id = _trim(url);
  if (!id) return Promise.reject(new Error('Template Novel: missing novel id/url'));

  return _apiGet('/novel/' + encodeURIComponent(id)).then(function (data) {
    var detail = _mapItem(data);
    if (!detail) throw new Error('Template Novel: invalid detail response');

    detail.description = data.description ? htmlText(data.description) : '';
    detail.status = data.status ? String(data.status).toLowerCase() : 'unknown';
    detail.genres = Array.isArray(data.genres) ? data.genres.map(String) : [];
    detail.studios = Array.isArray(data.authors) ? data.authors.map(String) : [];

    var rawChapters = Array.isArray(data.chapters) ? data.chapters : [];
    detail.episodes = [];
    for (var i = 0; i < rawChapters.length; i++) {
      var ch = rawChapters[i];
      if (!ch) continue;
      var num = ch.number != null ? Number(ch.number) : (i + 1);
      detail.episodes.push({
        id: String(ch.id != null ? ch.id : num),
        title: String(ch.title || ('Chapter ' + num)),
        number: isNaN(num) ? undefined : num,
        url: String(ch.url || ('chapter://' + (ch.id || num))),
        date: ch.date ? String(ch.date) : undefined
      });
    }
    return detail;
  });
}

function getEpisodes(url) {
  return getDetail(url).then(function (detail) {
    return detail.episodes || [];
  });
}

function getText(chapterUrl) {
  var ref = _trim(chapterUrl);
  if (!ref) return Promise.reject(new Error('Template Novel: missing chapter URL'));

  var path = '/chapter/' + encodeURIComponent(ref.replace(/^chapter:\/\//, ''));
  return _apiGet(path).then(function (data) {
    return {
      title: data.title ? String(data.title) : undefined,
      html: String(data.html || data.text || '')
    };
  });
}
