const assert = require('node:assert/strict');
const { loadProvider } = require('./_harness');

const mockSearchDocs = {
  response: {
    docs: [
      { identifier: 'Sintel', title: 'Sintel', year: 2010 }
    ]
  }
};

const mockSintelMetadata = {
  metadata: {
    identifier: 'Sintel',
    title: 'Sintel',
    year: '2010',
    creator: 'Blender Foundation',
    subject: ['blender', 'open movie'],
    description: 'Open movie fantasy short.'
  },
  files: [
    { name: 'sintel-2048-stereo.mp4', format: 'MPEG4', height: '872', width: '2048', size: '282690045' },
    { name: 'sintel-2048-stereo_512kb.mp4', format: '512Kb MPEG4', height: '240', width: '564', size: '77410288' },
    { name: 'sintel-2048-surround.mp4', format: 'MPEG4', height: '872', width: '2048', size: '310674005' }
  ]
};

const mockSeriesMetadata = {
  metadata: {
    identifier: 'classic_series',
    title: 'Classic Cartoon Collection',
    description: 'Two episodes.'
  },
  files: [
    { name: 'ep01_intro.mp4', height: '480', size: '50000000' },
    { name: 'ep01_intro_512kb.mp4', height: '240', size: '10000000' },
    { name: 'ep02_finale.mp4', height: '720', size: '90000000' }
  ]
};

async function run() {
  const { ctx } = loadProvider('providers/archive-animation.js', {
    sourceId: 'archive-animation',
    settings: { preferredQuality: 'highest', includeLowRes: false },
    fetch: async (url) => {
      if (url.includes('advancedsearch.php')) return { json: mockSearchDocs };
      if (url.includes('/metadata/Sintel')) return { json: mockSintelMetadata };
      if (url.includes('/metadata/classic_series')) return { json: mockSeriesMetadata };
      return { status: 404, json: {} };
    }
  });

  const info = ctx.getInfo();
  assert.equal(info.type, 'anime');

  const home = await ctx.getHome();
  assert.equal(home.length, 3);
  assert.equal(home[1].id, 'open-shorts');

  // Single short collapses stereo/surround/_512kb into one episode with multiple stream variants.
  const sintel = await ctx.getDetail('Sintel');
  assert.equal(sintel.episodes.length, 1);
  const sintelStreams = await ctx.getVideoSources(sintel.episodes[0].url);
  assert.equal(sintelStreams.length, 2);
  assert.equal(sintelStreams[0].quality, '720p');

  // Multi-episode item splits cleanly into distinct episodes and filters streams by stem.
  const series = await ctx.getDetail('classic_series');
  assert.equal(series.episodes.length, 2);
  assert.equal(series.episodes[0].title, 'ep01 intro');
  assert.equal(series.episodes[1].title, 'ep02 finale');
  const ep2Streams = await ctx.getVideoSources(series.episodes[1].url);
  assert.equal(ep2Streams.length, 1);
  assert.match(ep2Streams[0].url, /ep02_finale\.mp4$/);

  await assert.rejects(ctx.getVideoSources('bad-ref'));
  console.log('archive-animation tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
