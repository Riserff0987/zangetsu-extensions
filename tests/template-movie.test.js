const assert = require('node:assert/strict');
const { loadProvider } = require('./_harness');

const sampleMovie = {
  id: 'film-9',
  title: 'Open Horizon',
  cover: '/posters/film-9.jpg',
  description: 'A sample feature film.',
  status: 'released',
  year: 2025,
  genres: ['Sci-Fi'],
  cast: ['Alex Doe'],
  tmdbId: 99999,
  tmdbIsTv: false,
  imdbId: 'tt1234567'
};

async function run() {
  const { ctx } = loadProvider('templates/template-movie.js', {
    sourceId: 'template-movie',
    settings: {
      baseUrl: 'https://movies.local',
      preferredContainer: 'mp4'
    },
    fetch: async (url) => {
      if (url.includes('/home')) {
        return { json: { sections: [{ id: 'featured', title: 'Featured', items: [sampleMovie] }] } };
      }
      if (url.includes('/search?q=horizon')) {
        return { json: { items: [sampleMovie] } };
      }
      if (url.includes('/title/film-9')) {
        return { json: sampleMovie };
      }
      if (url.includes('/streams/film-9')) {
        return {
          json: {
            sources: [
              { url: 'https://cdn.local/movie.m3u8', quality: '1080p', container: 'hls', label: 'HLS' },
              { url: 'https://cdn.local/movie.mp4', quality: '1080p', container: 'mp4', label: 'Direct MP4' }
            ]
          }
        };
      }
      return { status: 404, json: {} };
    }
  });

  const home = await ctx.getHome();
  assert.equal(home[0].title, 'Featured');
  assert.equal(home[0].items[0].cover, 'https://movies.local/posters/film-9.jpg');

  const hits = await ctx.search('horizon', 1);
  assert.equal(hits[0].tmdbId, 99999);
  assert.equal(hits[0].tmdbIsTv, false);

  const detail = await ctx.getDetail('film-9');
  assert.equal(detail.status, 'completed');
  assert.equal(detail.imdbId, 'tt1234567');
  assert.equal(detail.episodes.length, 1);

  const sources = await ctx.getVideoSources(detail.episodes[0].url, true);
  assert.equal(sources.length, 2);
  // preferredContainer: 'mp4' bubbles MP4 ahead of HLS.
  assert.equal(sources[0].container, 'mp4');

  await assert.rejects(ctx.getDetail(''));
  console.log('template-movie tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
