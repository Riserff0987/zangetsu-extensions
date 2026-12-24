/**
 * Internet Archive Movies Provider for Zangetsu (Native JS Runtime)
 *
 * Official public JSON APIs used:
 *   - Search:   https://archive.org/advancedsearch.php
 *   - Metadata: https://archive.org/metadata/{identifier}
 *   - Streams:  https://archive.org/download/{identifier}/{filename}
 *   - Posters:  https://archive.org/services/img/{identifier}
 *
 * Hosts public-domain and open-license feature films from Archive.org's
 * `feature_films` collection. ES5-compatible for QuickJS & JavaScriptCore.
 */

var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'archive-movies';
var SITE = 'https://archive.org';
var VERSION = '1.0.0';
var BASE_QUERY = 'collection:feature_films AND mediatype:movies AND NOT subject:adult AND NOT subject:erotica AND NOT collection:erotica';
var HOME_ROWS = [
  { id: 'popular', title: 'Popular Public-Domain Films', query: BASE_QUERY },
  { id: 'scifi-horror', title: 'Classic Sci-Fi & Horror', query: BASE_QUERY + ' AND (subject:sci-fi OR subject:"science fiction" OR subject:horror)' },
  { id: 'comedy', title: 'Classic Comedy', query: BASE_QUERY + ' AND subject:comedy' }
];

// ── Metadata & Settings ────────────────────────────────────────────────────

function getInfo() {
  return {
    name: 'Archive.org Movies',
    lang: 'en',
    baseUrl: SITE,
    logo: SITE + '/favicon.ico',
    type: 'movie',
    version: VERSION
  };
}

function getSettings() {
  return [
    {
      key: 'preferredQuality',
      label: 'Preferred quality',
      type: 'enum',
      default: 'highest',
      options: [
        { value: 'highest', label: 'Highest available' },
        { value: '720p', label: '720p' },
        { value: '480p', label: '480p' },
        { value: '240p', label: '240p (data saver)' }
      ]
    },
    {
      key: 'includeLowRes',
      label: 'Include 512Kb low-res streams when HD exists',
      type: 'bool',
      default: false
    },
    {
      key: 'rowsPerPage',
      label: 'Results per page',
      type: 'enum',
      default: '20',
      options: [
        { value: '15', label: '15' },
        { value: '20', label: '20' },
        { value: '30', label: '30' }
      ]
    }
  ];
}

// ── Helpers ────────────────────────────────────────────────────────────────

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

function _rowsPerPage() {
  var n = parseInt(_settings().rowsPerPage || '20', 10);
  if (isNaN(n) || n < 5) return 20;
  return n > 50 ? 50 : n;
}

function _escapeTerm(raw) {
  return _trim(raw)
    .replace(/[\[\]{}()~^"\\:*?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function _encodePath(name) {
  var parts = String(name || '').split('/');
  for (var i = 0; i < parts.length; i++) {
    parts[i] = encodeURIComponent(parts[i]);
  }
  return parts.join('/');
}

function _fetchJson(url, timeoutMs) {
  return fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    timeoutMs: timeoutMs || 15000
  }).then(function (res) {
    if (!res.ok) throw new Error('Archive Movies: HTTP ' + res.status);
    try {
      return JSON.parse(res.body || '{}');
    } catch (e) {
      throw new Error('Archive Movies: invalid JSON response');
    }
  });
}

function _searchQuery(luceneQuery, page, rows) {
  var p = parseInt(page, 10) || 1;
  var r = rows || _rowsPerPage();
  var url = SITE + '/advancedsearch.php'
    + '?q=' + encodeURIComponent(luceneQuery)
    + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&fl%5B%5D=downloads'
    + '&sort%5B%5D=downloads+desc'
    + '&rows=' + r
    + '&page=' + p
    + '&output=json';
  return _fetchJson(url).then(function (data) {
    var docs = (data && data.response && Array.isArray(data.response.docs)) ? data.response.docs : [];
    var out = [];
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      if (!d || !d.identifier) continue;
      var id = String(d.identifier);
      var title = Array.isArray(d.title) ? String(d.title[0] || id) : String(d.title || id);
      out.push({
        id: id,
        title: title,
        url: id,
        cover: SITE + '/services/img/' + encodeURIComponent(id),
        type: 'movie',
        sourceId: SOURCE_ID
      });
    }
    return out;
  });
}

function _toArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String);
  return [String(val)];
}

function _heightFromFile(f) {
  var h = parseInt(f.height, 10);
  if (!isNaN(h) && h > 0) return h;
  var m = String(f.name || '').match(/(?:_|-)(\d{3,4})p/i);
  if (m) return parseInt(m[1], 10);
  if (/512kb/i.test(String(f.name || '')) || /512kb/i.test(String(f.format || ''))) return 240;
  return 0;
}

function _qualityLabel(h) {
  if (h >= 1000) return '1080p';
  if (h >= 700) return '720p';
  if (h >= 400) return '480p';
  if (h >= 200) return '240p';
  return 'auto';
}

function _isPlayableVideo(f) {
  if (!f || !f.name) return false;
  var name = String(f.name);
  if (/\.mp4$/i.test(name)) return true;
  if (/\.m3u8$/i.test(name)) return true;
  return false;
}

function _isSubtitle(f) {
  if (!f || !f.name) return false;
  return /\.(vtt|srt)$/i.test(String(f.name));
}

function _subtitleLabel(name) {
  if (/\.asr\./i.test(name)) return { lang: 'en', label: 'English (auto)' };
  var m = String(name).match(/\.([a-z]{2,3})\.(?:vtt|srt)$/i);
  if (m) return { lang: m[1].toLowerCase(), label: m[1].toUpperCase() };
  return { lang: 'en', label: 'Subtitles' };
}

function _formatBytes(bytes) {
  var n = parseInt(bytes, 10);
  if (isNaN(n) || n <= 0) return '';
  if (n >= 1073741824) return (n / 1073741824).toFixed(1) + ' GB';
  return Math.round(n / 1048576) + ' MB';
}

function _pickStreams(id, files) {
  var s = _settings();
  var includeLowRes = s.includeLowRes === true || s.includeLowRes === 'true';
  var preferred = _trim(s.preferredQuality || 'highest');

  var subtitles = [];
  var videos = [];
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    if (_isSubtitle(f)) {
      var info = _subtitleLabel(String(f.name));
      subtitles.push({
        url: SITE + '/download/' + encodeURIComponent(id) + '/' + _encodePath(f.name),
        lang: info.lang,
        label: info.label,
        format: /\.vtt$/i.test(String(f.name)) ? 'vtt' : 'srt',
        'default': subtitles.length === 0
      });
    } else if (_isPlayableVideo(f)) {
      videos.push(f);
    }
  }

  var hasHigher = false;
  for (var j = 0; j < videos.length; j++) {
    if (!/_512kb\.mp4$/i.test(String(videos[j].name))) {
      hasHigher = true;
      break;
    }
  }

  var out = [];
  for (var k = 0; k < videos.length; k++) {
    var vf = videos[k];
    var name = String(vf.name);
    if (!includeLowRes && hasHigher && /_512kb\.mp4$/i.test(name)) continue;

    var height = _heightFromFile(vf);
    var quality = _qualityLabel(height);
    var size = _formatBytes(vf.size);
    var variant = /surround/i.test(name) ? ' · Surround' : (/stereo/i.test(name) ? ' · Stereo' : '');
    var label = 'Archive.org ' + quality + variant + (size ? ' [' + size + ']' : '');
    var isHls = /\.m3u8$/i.test(name);

    out.push({
      url: SITE + '/download/' + encodeURIComponent(id) + '/' + _encodePath(name),
      label: label,
      quality: quality,
      container: isHls ? 'hls' : 'mp4',
      headers: {},
      kind: 'unknown',
      audioLang: 'en',
      subtitles: subtitles,
      _height: height
    });
  }

  out.sort(function (a, b) {
    if (preferred === '720p') {
      return Math.abs(a._height - 720) - Math.abs(b._height - 720);
    }
    if (preferred === '480p') {
      return Math.abs(a._height - 480) - Math.abs(b._height - 480);
    }
    if (preferred === '240p') {
      return (a._height || 9999) - (b._height || 9999);
    }
    return b._height - a._height;
  });

  for (var m = 0; m < out.length; m++) {
    delete out[m]._height;
  }
  return out;
}

function _rowQueryById(rowId) {
  for (var i = 0; i < HOME_ROWS.length; i++) {
    if (HOME_ROWS[i].id === rowId) return HOME_ROWS[i].query;
  }
  return BASE_QUERY;
}

// ── Provider Contract ──────────────────────────────────────────────────────

function getHome() {
  return Promise.all(HOME_ROWS.map(function (row) {
    return _searchQuery(row.query, 1, 15).then(function (items) {
      return { id: row.id, title: row.title, items: items };
    });
  }));
}

function getHomePage(rowId, page) {
  return _searchQuery(_rowQueryById(String(rowId || 'popular')), page);
}

function popular(opts) {
  var page = (opts && opts.page) ? parseInt(opts.page, 10) : 1;
  return _searchQuery(BASE_QUERY, page);
}

function search(query, page) {
  var cleaned = _escapeTerm(query);
  if (!cleaned) return Promise.resolve([]);
  var q = BASE_QUERY + ' AND (title:(' + cleaned + ') OR creator:(' + cleaned + ') OR description:(' + cleaned + '))';
  return _searchQuery(q, page);
}

function getDetail(url) {
  var id = _trim(url);
  if (!id) return Promise.reject(new Error('Archive Movies: missing identifier'));

  return _fetchJson(SITE + '/metadata/' + encodeURIComponent(id), 20000).then(function (data) {
    var meta = (data && data.metadata) ? data.metadata : {};
    var title = Array.isArray(meta.title) ? String(meta.title[0] || id) : String(meta.title || id);
    var desc = Array.isArray(meta.description) ? meta.description.join('\n') : String(meta.description || '');
    var yearRaw = Array.isArray(meta.year) ? meta.year[0] : meta.year;
    var dateRaw = Array.isArray(meta.date) ? meta.date[0] : meta.date;
    var yearMatch = String(yearRaw || dateRaw || '').match(/(\d{4})/);

    return {
      id: id,
      title: title,
      url: id,
      cover: SITE + '/services/img/' + encodeURIComponent(id),
      description: htmlText(desc),
      status: 'completed',
      genres: _toArray(meta.subject).slice(0, 8),
      studios: _toArray(meta.creator),
      year: yearMatch ? yearMatch[1] : undefined,
      type: 'movie',
      sourceId: SOURCE_ID,
      episodes: [
        {
          id: id,
          title: title,
          number: 1,
          url: 'archive-movie://' + id
        }
      ]
    };
  });
}

function getEpisodes(url) {
  return getDetail(url).then(function (d) { return d.episodes; });
}

function getVideoSources(episodeUrl) {
  var ref = _trim(episodeUrl).replace(/^archive-movie:\/\//, '');
  if (!ref) return Promise.reject(new Error('Archive Movies: invalid stream ref'));

  return _fetchJson(SITE + '/metadata/' + encodeURIComponent(ref), 20000).then(function (data) {
    var files = (data && Array.isArray(data.files)) ? data.files : [];
    var streams = _pickStreams(ref, files);
    if (!streams.length) {
      throw new Error('Archive Movies: no MP4/HLS stream found for ' + ref);
    }
    return streams;
  });
}
