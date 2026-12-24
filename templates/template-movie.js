/**
 * Template Movie & Series Provider for Zangetsu (Native JS Runtime)
 *
 * Compatible with Android, Android TV, iOS, tvOS, and Desktop (QuickJS & JSC).
 * Written in ES5-style JS so it runs reliably across every Zangetsu engine.
 *
 * TODO: Replace DEFAULT_BASE_URL and endpoint paths below with your own
 * authorized JSON API or self-hosted media catalog.
 *
 * Expected example API endpoints (customize inside _apiGet / mappers):
 *   GET {baseUrl}/home
 *       -> { sections: [{ id: "featured", title: "Featured", items: [Item] }] }
 *   GET {baseUrl}/sections/{rowId}?page=1
 *       -> { items: [Item] }
 *   GET {baseUrl}/popular?page=1&dateRange=7
 *       -> { items: [Item] }
 *   GET {baseUrl}/search?q=title&page=1
 *       -> { items: [Item] }
 *   GET {baseUrl}/title/{id}
 *       -> { id, title, cover, banner, description, status, year, genres, cast,
 *            tmdbId, tmdbIsTv, imdbId, episodes: [{ id, number, season, title, url }] }
 *   GET {baseUrl}/streams/{streamId}
 *       -> { sources: [{ url, label, quality, container, audioLang, headers, subtitles }] }
 */

var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'template-movie';
var DEFAULT_BASE_URL = 'https://movies.example.invalid';
var VERSION = '1.0.0';

// ── Metadata & Settings ────────────────────────────────────────────────────

function getInfo() {
  return {
    name: 'Template Movie Source',
    lang: 'en',
    baseUrl: _baseUrl(),
    type: 'movie',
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
    },
    {
      key: 'preferredContainer',
      label: 'Preferred stream format',
      type: 'enum',
      default: 'any',
      options: [
        { value: 'any', label: 'Any' },
        { value: 'hls', label: 'HLS (.m3u8)' },
        { value: 'mp4', label: 'MP4' }
      ]
    }
  ];
}

// ── Internal Helpers ───────────────────────────────────────────────────────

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

function _headers() {
  var h = {
    'Accept': 'application/json',
    'User-Agent': 'ZangetsuProvider/' + VERSION
  };
  var apiKey = _trim(_settings().apiKey || '');
  if (apiKey) h['Authorization'] = 'Bearer ' + apiKey;
  return h;
}

function _apiGet(path, timeoutMs) {
  var url = _baseUrl() + path;
  return fetch(url, {
    method: 'GET',
    headers: _headers(),
    timeoutMs: timeoutMs || 15000
  }).then(function (res) {
    if (!res.ok) {
      throw new Error('Template Movie: HTTP ' + res.status + ' for ' + path);
    }
    try {
      return JSON.parse(res.body || '{}');
    } catch (e) {
      throw new Error('Template Movie: invalid JSON from ' + path);
    }
  });
}

function _mapItem(raw) {
  if (!raw || !raw.id || !raw.title) return null;
  var item = {
    id: String(raw.id),
    title: String(raw.title),
    url: String(raw.url || raw.id),
    type: 'movie',
    sourceId: SOURCE_ID
  };
  if (raw.cover) item.cover = absUrl(String(raw.cover), _baseUrl());
  if (raw.banner) item.banner = absUrl(String(raw.banner), _baseUrl());
  if (raw.quality) item.quality = String(raw.quality);
  if (raw.tmdbId != null && !isNaN(parseInt(raw.tmdbId, 10))) {
    item.tmdbId = parseInt(raw.tmdbId, 10);
    item.tmdbIsTv = !!raw.tmdbIsTv;
  }
  if (raw.imdbId) item.imdbId = String(raw.imdbId);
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

function _normalizeStatus(raw) {
  var s = _trim(raw).toLowerCase();
  if (s === 'ongoing' || s === 'returning series') return 'ongoing';
  if (s === 'completed' || s === 'released' || s === 'ended') return 'completed';
  if (s === 'hiatus') return 'hiatus';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'unknown';
}

// ── Provider Contract ──────────────────────────────────────────────────────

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

function getHomePage(rowId, page) {
  var p = parseInt(page, 10) || 1;
  var path = '/sections/' + encodeURIComponent(String(rowId || '')) + '?page=' + p;
  return _apiGet(path).then(function (data) {
    return _mapItems(Array.isArray(data) ? data : data.items);
  });
}

function popular(opts) {
  var o = opts || {};
  var dateRange = parseInt(o.dateRange, 10) || 7;
  var page = parseInt(o.page, 10) || 1;
  return _apiGet('/popular?dateRange=' + dateRange + '&page=' + page).then(function (data) {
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
  if (!id) return Promise.reject(new Error('Template Movie: missing title id/url'));

  return _apiGet('/title/' + encodeURIComponent(id), 20000).then(function (data) {
    var detail = _mapItem(data);
    if (!detail) throw new Error('Template Movie: invalid detail response');

    detail.description = data.description ? htmlText(data.description) : '';
    detail.status = _normalizeStatus(data.status);
    detail.genres = Array.isArray(data.genres) ? data.genres.map(String) : [];
    detail.studios = Array.isArray(data.studios) ? data.studios.map(String) : [];
    detail.cast = Array.isArray(data.cast) ? data.cast.map(String) : [];
    if (data.year != null) detail.year = String(data.year);

    // Optional tracker sync IDs for Simkl.
    // tmdbIsTv is required whenever tmdbId is set (TMDB movie and TV IDs overlap).
    if (data.tmdbId != null && !isNaN(parseInt(data.tmdbId, 10))) {
      detail.tmdbId = parseInt(data.tmdbId, 10);
      detail.tmdbIsTv = !!data.tmdbIsTv;
    }
    if (data.imdbId) detail.imdbId = String(data.imdbId);

    var rawEps = Array.isArray(data.episodes) ? data.episodes : [];
    if (!rawEps.length && !detail.tmdbIsTv) {
      // Single playable entry for a movie when no explicit episodes array is returned.
      detail.episodes = [{
        id: detail.id,
        title: detail.title,
        number: 1,
        url: 'stream://' + detail.id
      }];
    } else {
      detail.episodes = [];
      for (var i = 0; i < rawEps.length; i++) {
        var r = rawEps[i];
        if (!r) continue;
        var num = r.number != null ? Number(r.number) : (i + 1);
        var ep = {
          id: String(r.id != null ? r.id : num),
          title: String(r.title || ('Episode ' + num)),
          number: isNaN(num) ? undefined : num,
          url: String(r.url || ('stream://' + (r.id || detail.id + '-' + num)))
        };
        if (r.date) ep.date = String(r.date);
        if (r.thumbnail) ep.thumbnail = absUrl(String(r.thumbnail), _baseUrl());
        detail.episodes.push(ep);
      }
    }
    return detail;
  });
}

function getEpisodes(url) {
  return getDetail(url).then(function (detail) {
    return detail.episodes || [];
  });
}

function getVideoSources(episodeUrl, fast) {
  var ref = _trim(episodeUrl);
  if (!ref) return Promise.reject(new Error('Template Movie: missing stream reference'));

  var preferred = _trim(_settings().preferredContainer || 'any');
  var path = '/streams/' + encodeURIComponent(ref.replace(/^stream:\/\//, ''));
  return _apiGet(path, fast ? 8000 : 15000).then(function (data) {
    var list = Array.isArray(data.sources) ? data.sources : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || !s.url) continue;
      var container = (s.container === 'hls' || s.container === 'mp4') ? s.container : 'unknown';

      var subs = [];
      if (Array.isArray(s.subtitles)) {
        for (var j = 0; j < s.subtitles.length; j++) {
          var t = s.subtitles[j];
          if (!t || !t.url) continue;
          subs.push({
            url: String(t.url),
            lang: String(t.lang || t.label || 'en'),
            label: String(t.label || t.lang || 'Subtitle'),
            format: String(t.format || 'vtt'),
            'default': !!t['default']
          });
        }
      }

      out.push({
        url: String(s.url),
        label: String(s.label || ('Stream ' + (i + 1))),
        quality: String(s.quality || 'auto'),
        container: container,
        headers: (s.headers && typeof s.headers === 'object') ? s.headers : {},
        kind: 'unknown',
        audioLang: s.audioLang ? String(s.audioLang) : 'en',
        subtitles: subs
      });
    }

    if (preferred === 'hls' || preferred === 'mp4') {
      out.sort(function (a, b) {
        var am = a.container === preferred ? 1 : 0;
        var bm = b.container === preferred ? 1 : 0;
        return bm - am;
      });
    }
    return out;
  });
}
