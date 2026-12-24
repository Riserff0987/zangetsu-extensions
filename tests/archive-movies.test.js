const assert = require('node:assert/strict');
const { loadProvider } = require('./_harness');

const mockSearchDocs = {
  response: {
    docs: [
      { identifier: 'charlie_chaplin_film_fest', title: 'Charlie Chaplin Festival', year: 1938, downloads: 1521441 }
    ]
  }
};

const mockMetadata = {
  metadata: {
    identifier: 'charlie_chaplin_film_fest',
    title: 'Charlie Chaplin Festival',
    year: '1938',
    creator: 'Charlie Chaplin',
    subject: ['comedy', 'silent'],
    description: '<p>Four <b>classic</b> shorts &amp; music.</p>'
  },
  files: [
    { name: 'charlie_chaplin_film_fest.asr.srt', format: 'SubRip', size: '19033' },
    { name: 'charlie_chaplin_film_fest.mp4', format: 'h.264', height: '480', width: '640', size: '483532211' },
    { name: 'charlie_chaplin_film_fest_512kb.mp4', format: '512Kb MPEG4', height: '240', width: '320', size: '337713518' }
  ]
};

async function run() {
  const { ctx, calls } = loadProvider('providers/archive-movies.js', {
    sourceId: 'archive-movies',
    settings: { preferredQuality: 'highest', includeLowRes: false, rowsPerPage: '15' },
    fetch: async (url) => {
      if (url.includes('advancedsearch.php')) return { json: mockSearchDocs };
      if (url.includes('/metadata/charlie_chaplin_film_fest')) return { json: mockMetadata };
      return { status: 404, json: {} };
    }
  });

  const info = ctx.getInfo();
  assert.equal(info.type, 'movie');
  assert.equal(info.version, '1.0.0');

  const home = await ctx.getHome();
  assert.equal(home.length, 3);
  assert.equal(home[0].id, 'popular');
  assert.equal(home[0].items[0].cover, 'https://archive.org/services/img/charlie_chaplin_film_fest');

  const page2 = await ctx.getHomePage('comedy', 2);
  assert.equal(page2.length, 1);
  assert.match(calls.at(-1).url, /rows=15/);
  assert.match(calls.at(-1).url, /page=2/);

  assert.equal((await ctx.search('   ', 1)).length, 0);
  const hits = await ctx.search('chaplin', 1);
  assert.equal(hits[0].id, 'charlie_chaplin_film_fest');

  const detail = await ctx.getDetail('charlie_chaplin_film_fest');
  assert.equal(detail.year, '1938');
  assert.equal(detail.description, 'Four classic shorts & music.');
  assert.equal(detail.episodes.length, 1);

  const streams = await ctx.getVideoSources(detail.episodes[0].url);
  // Low-res _512kb derivative excluded when includeLowRes is false.
  assert.equal(streams.length, 1);
  assert.equal(streams[0].container, 'mp4');
  assert.equal(streams[0].quality, '480p');
  assert.equal(streams[0].subtitles.length, 1);
  assert.equal(streams[0].subtitles[0].format, 'srt');
  assert.equal(streams[0].subtitles[0].label, 'English (auto)');

  await assert.rejects(ctx.getVideoSources(''));
  console.log('archive-movies tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
