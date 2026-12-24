const assert = require('node:assert/strict');
const { loadProvider } = require('./_harness');

const sampleAnime = {
  id: 'show-1',
  title: 'Example Quest',
  englishTitle: 'Example Quest EN',
  cover: '/img/cover.jpg',
  banner: '/img/banner.jpg',
  description: '<p>A &amp; B <b>adventure</b>.</p>',
  status: 'ongoing',
  year: 2026,
  genres: ['Action', 'Adventure'],
  studios: ['Studio Demo'],
  malId: 12345,
  subCount: 2,
  dubCount: 1,
  episodes: [
    { id: 'ep-1', number: 1, title: 'Pilot', url: 'ep://ep-1' },
    { id: 'ep-2', number: 2, title: 'Journey', url: 'ep://ep-2' }
  ]
};

async function run() {
  const { ctx, calls } = loadProvider('templates/template-anime.js', {
    sourceId: 'template-anime',
    settings: {
      baseUrl: 'https://demo.local/',
      apiKey: 'secret-token',
      preferredQuality: '720p',
      includeDub: false
    },
    fetch: async (url) => {
      if (url.includes('/home')) {
        return { json: { sections: [{ id: 'trending', title: 'Trending', items: [sampleAnime] }] } };
      }
      if (url.includes('/sections/trending?page=2')) {
        return { json: { items: [sampleAnime] } };
      }
      if (url.includes('/popular')) {
        return { json: { items: [sampleAnime] } };
      }
      if (url.includes('/search?q=quest')) {
        return { json: { items: [sampleAnime] } };
      }
      if (url.includes('/anime/show-1')) {
        return { json: sampleAnime };
      }
      if (url.includes('/episodes/ep-1')) {
        return {
          json: {
            sources: [
              { url: 'https://cdn.local/1080.m3u8', quality: '1080p', container: 'hls', kind: 'sub', label: 'Main 1080p' },
              {
                url: 'https://cdn.local/720.m3u8',
                quality: '720p',
                container: 'hls',
                kind: 'sub',
                label: 'Main 720p',
                subtitles: [{ url: 'https://cdn.local/en.vtt', lang: 'en', label: 'English', format: 'vtt', default: true }]
              },
              { url: 'https://cdn.local/dub.m3u8', quality: '1080p', container: 'hls', kind: 'dub', label: 'Dub 1080p' }
            ]
          }
        };
      }
      return { status: 404, json: { error: 'not found' } };
    }
  });

  const info = ctx.getInfo();
  assert.equal(info.type, 'anime');
  assert.equal(info.baseUrl, 'https://demo.local');

  const home = await ctx.getHome({ category: 'sub' });
  assert.equal(home.length, 1);
  assert.equal(home[0].id, 'trending');
  assert.equal(home[0].items[0].cover, 'https://demo.local/img/cover.jpg');

  const page2 = await ctx.getHomePage('trending', 2, { category: 'sub' });
  assert.equal(page2.length, 1);

  const pop = await ctx.popular({ category: 'sub', dateRange: 7, page: 1 });
  assert.equal(pop.length, 1);

  const emptyResults = await ctx.search('   ', 1);
  assert.equal(emptyResults.length, 0);
  const results = await ctx.search('quest', 1);
  assert.equal(results[0].id, 'show-1');
  assert.equal(results[0].sourceId, 'template-anime');

  const detail = await ctx.getDetail('show-1', { category: 'sub' });
  assert.equal(detail.malId, 12345);
  assert.equal(detail.description, 'A & B adventure.');
  assert.equal(detail.episodes.length, 2);

  const episodes = await ctx.getEpisodes('show-1', { category: 'sub' });
  assert.equal(episodes.length, 2);

  const sources = await ctx.getVideoSources(episodes[0].url, false);
  // Dub filtered out by includeDub: false, and 720p bubbled first by preferredQuality.
  assert.equal(sources.length, 2);
  assert.equal(sources[0].quality, '720p');
  assert.equal(sources[0].subtitles.length, 1);
  assert.equal(sources[0].subtitles[0].default, true);

  assert.ok(calls.every((c) => c.opts.headers.Authorization === 'Bearer secret-token'));
  await assert.rejects(ctx.getVideoSources(''));
  console.log('template-anime tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
