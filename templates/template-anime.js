/**
 * Template Anime Provider for Zangetsu (Native JS Runtime)
 *
 * Compatible with Android, Android TV, iOS, tvOS, and Desktop (QuickJS & JSC).
 * Written in ES5-style JS so it runs reliably across every Zangetsu engine.
 *
 * TODO: Replace DEFAULT_BASE_URL and the endpoint paths below with your own
 * authorized JSON API or site scraper logic.
 *
 * Expected example API endpoints (customize inside _apiGet / mappers):
 *   GET {baseUrl}/home?category=sub
 *       -> { sections: [{ id: "trending", title: "Trending", items: [Item] }] }
 *   GET {baseUrl}/sections/{rowId}?page=1&category=sub
 *       -> { items: [Item] }
 *   GET {baseUrl}/popular?page=1&category=sub&dateRange=7
 *       -> { items: [Item] }
 *   GET {baseUrl}/search?q=title&page=1&category=sub
 *       -> { items: [Item] }
 *   GET {baseUrl}/anime/{id}?category=sub
 *       -> { id, title, englishTitle, cover, banner, description, status,
 *            year, genres, studios, malId, subCount, dubCount, episodes: [Ep] }
 *   GET {baseUrl}/episodes/{episodeId}
 *       -> { sources: [{ url, label, quality, container, kind, audioLang,
 *                        headers, subtitles: [{ url, lang, label, format, default }] }] }
 */

var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'template-anime';
var DEFAULT_BASE_URL = 'https://api.example.invalid';
var VERSION = '1.0.0';

// ── Metadata & Settings ────────────────────────────────────────────────────

function getInfo() {
  return {
    name: 'Template Anime Source',
    lang: 'en',
    baseUrl: _baseUrl(),
    type: 'anime',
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
      key: 'preferredQuality',
      label: 'Preferred quality',
      type: 'enum',
      default: 'auto',
      options: [
        { value: 'auto', label: 'Auto' },
        { value: '1080p', label: '1080p' },
        { value: '720p', label: '720p' },
        { value: '480p', label: '480p' }
      ]
    },
    {
      key: 'includeDub',
      label: 'Include dub sources when available',
      type: 'bool',
      default: true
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
      throw new Error('Template Anime: HTTP ' + res.status + ' for ' + path);
    }
    try {
      return JSON.parse(res.body || '{}');
    } catch (e) {
      throw new Error('Template Anime: invalid JSON from ' + path);
    }
  });
}

function _mapItem(raw) {
  if (!raw || !raw.id || !raw.title) return null;
  var item = {
    id: String(raw.id),
    title: String(raw.title),
    url: String(raw.url || raw.id),
    type: 'anime',
    sourceId: SOURCE_ID
  };
  if (raw.englishTitle) item.englishTitle = String(raw.englishTitle);
  if (raw.cover) item.cover = absUrl(String(raw.cover), _baseUrl());
  if (raw.banner) item.banner = absUrl(String(raw.banner), _baseUrl());
  if (raw.malId != null) item.malId = parseInt(raw.malId, 10) || undefined;
  if (raw.anilistId != null) item.anilistId = parseInt(raw.anilistId, 10) || undefined;
  if (raw.subCount != null) item.subCount = parseInt(raw.subCount, 10);
  if (raw.dubCount != null) item.dubCount = parseInt(raw.dubCount, 10);
  if (raw.dubBadge) item.dubBadge = String(raw.dubBadge);
  if (Array.isArray(raw.genres)) item.genres = raw.genres.map(String);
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

function _mapEpisode(raw, fallbackIndex) {
  if (!raw) return null;
  var num = raw.number != null ? Number(raw.number) : fallbackIndex;
  var id = String(raw.id != null ? raw.id : num);
  var url = String(raw.url || ('ep://' + id));
  var ep = {
    id: id,
    title: String(raw.title || ('Episode ' + num)),
    number: isNaN(num) ? undefined : num,
    url: url,
    filler: !!raw.filler
  };
  if (raw.date) ep.date = String(raw.date);
  if (raw.thumbnail) ep.thumbnail = absUrl(String(raw.thumbnail), _baseUrl());
  return ep;
}

function _normalizeStatus(raw) {
  var s = _trim(raw).toLowerCase();
  if (s === 'ongoing' || s === 'releasing' || s === 'airing') return 'ongoing';
  if (s === 'completed' || s === 'finished') return 'completed';
  if (s === 'hiatus') return 'hiatus';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'unknown';
}

function _qualityScore(q) {
  var m = String(q || '').match(/(\d{3,4})p/i);
  return m ? parseInt(m[1], 10) : 0;
}

// ── Provider Contract ──────────────────────────────────────────────────────

function getHome(opts) {
  var cat = (opts && opts.category) ? String(opts.category) : 'sub';
  return _apiGet('/home?category=' + encodeURIComponent(cat)).then(function (data) {
    var sections = Array.isArray(data.sections) ? data.sections : [];
    var out = [];
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      if (!sec || !sec.title) continue;
      var items = _mapItems(sec.items);
      if (!items.length) continue;
      var row = { title: String(sec.title), items: items };
      // Supplying `id` enables server-side paging via getHomePage(rowId, page, opts).
      if (sec.id) row.id = String(sec.id);
      out.push(row);
    }
    return out;
  });
}

function getHomePage(rowId, page, opts) {
  var cat = (opts && opts.category) ? String(opts.category) : 'sub';
  var p = parseInt(page, 10) || 1;
  var path = '/sections/' + encodeURIComponent(String(rowId || '')) +
    '?page=' + p + '&category=' + encodeURIComponent(cat);
  return _apiGet(path).then(function (data) {
    var items = Array.isArray(data) ? data : data.items;
    return _mapItems(items);
  });
}

function popular(opts) {
  var o = opts || {};
  var cat = o.category ? String(o.category) : 'sub';
  var dateRange = parseInt(o.dateRange, 10) || 7;
  var page = parseInt(o.page, 10) || 1;
  var path = '/popular?category=' + encodeURIComponent(cat) +
    '&dateRange=' + dateRange + '&page=' + page;
  return _apiGet(path).then(function (data) {
    return _mapItems(Array.isArray(data) ? data : data.items);
  });
}

function search(query, page, opts) {
  var q = _trim(query);
  if (!q) return Promise.resolve([]);
  var p = parseInt(page, 10) || 1;
  var cat = (opts && opts.category) ? String(opts.category) : '';
  var path = '/search?q=' + encodeURIComponent(q) + '&page=' + p +
    (cat ? '&category=' + encodeURIComponent(cat) : '');
  return _apiGet(path).then(function (data) {
    return _mapItems(Array.isArray(data) ? data : data.items);
  });
}

function getDetail(url, opts) {
  var id = _trim(url);
  if (!id) return Promise.reject(new Error('Template Anime: missing media id/url'));
  var cat = (opts && opts.category === 'dub') ? 'dub' : 'sub';
  var path = '/anime/' + encodeURIComponent(id) + '?category=' + encodeURIComponent(cat);

  return _apiGet(path, 20000).then(function (data) {
    var detail = _mapItem(data);
    if (!detail) throw new Error('Template Anime: invalid detail response');

    detail.description = data.description ? htmlText(data.description) : '';
    detail.status = _normalizeStatus(data.status);
    detail.genres = Array.isArray(data.genres) ? data.genres.map(String) : [];
    detail.studios = Array.isArray(data.studios) ? data.studios.map(String) : [];
    if (data.year != null) detail.year = String(data.year);

    // Optional tracker sync ID for AniList, MyAnimeList, and Simkl.
    if (data.malId != null && !isNaN(parseInt(data.malId, 10))) {
      detail.malId = parseInt(data.malId, 10);
    }

    var rawEps = Array.isArray(data.episodes) ? data.episodes : [];
    var episodes = [];
    for (var i = 0; i < rawEps.length; i++) {
      var ep = _mapEpisode(rawEps[i], i + 1);
      if (ep) episodes.push(ep);
    }
    detail.episodes = episodes;
    detail.subCount = data.subCount != null ? parseInt(data.subCount, 10) : episodes.length;
    detail.dubCount = data.dubCount != null ? parseInt(data.dubCount, 10) : 0;
    return detail;
  });
}

function getEpisodes(url, opts) {
  return getDetail(url, opts).then(function (detail) {
    return detail.episodes || [];
  });
}

function getVideoSources(episodeUrl, fast) {
  var epRef = _trim(episodeUrl);
  if (!epRef) return Promise.reject(new Error('Template Anime: missing episode URL'));

  var includeDub = _settings().includeDub !== false;
  var preferred = _trim(_settings().preferredQuality || 'auto');
  var timeoutMs = fast ? 8000 : 15000;
  var path = '/episodes/' + encodeURIComponent(epRef.replace(/^ep:\/\//, ''));

  return _apiGet(path, timeoutMs).then(function (data) {
    var list = Array.isArray(data.sources) ? data.sources : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || !s.url) continue;
      var kind = (s.kind === 'dub' || s.kind === 'sub' || s.kind === 'raw') ? s.kind : 'unknown';
      if (!includeDub && kind === 'dub') continue;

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
        label: String(s.label || ('Server ' + (i + 1))),
        quality: String(s.quality || 'auto'),
        container: (s.container === 'hls' || s.container === 'mp4') ? s.container : 'unknown',
        headers: (s.headers && typeof s.headers === 'object') ? s.headers : {},
        kind: kind,
        audioLang: s.audioLang ? String(s.audioLang) : (kind === 'dub' ? 'en' : 'ja'),
        subtitles: subs
      });
    }

    // Bubble the user's preferred quality to the front if configured.
    if (preferred && preferred !== 'auto') {
      var targetScore = _qualityScore(preferred);
      out.sort(function (a, b) {
        var am = _qualityScore(a.quality) === targetScore ? 1 : 0;
        var bm = _qualityScore(b.quality) === targetScore ? 1 : 0;
        return bm - am;
      });
    }
    return out;
  });
}
