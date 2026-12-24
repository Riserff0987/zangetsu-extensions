const assert = require('node:assert/strict');
const { loadProvider } = require('./_harness');

const sampleNovel = {
  id: 'novel-1',
  title: 'Chronicle One',
  cover: '/covers/novel-1.png',
  description: 'A sample web novel.',
  status: 'ongoing',
  genres: ['Fantasy'],
  authors: ['A. Writer'],
  chapters: [
    { id: 'ch-1', number: 1, title: 'Chapter 1: Beginning', url: 'chapter://ch-1' }
  ]
};

async function run() {
  const { ctx } = loadProvider('templates/template-novel.js', {
    sourceId: 'template-novel',
    settings: { baseUrl: 'https://novels.local' },
    fetch: async (url) => {
      if (url.includes('/search?q=chronicle')) return { json: { items: [sampleNovel] } };
      if (url.includes('/novel/novel-1')) return { json: sampleNovel };
      if (url.includes('/chapter/ch-1')) {
        return { json: { title: 'Chapter 1: Beginning', html: '<p>Once upon a time.</p>' } };
      }
      return { status: 404, json: {} };
    }
  });

  const hits = await ctx.search('chronicle', 1);
  assert.equal(hits[0].type, 'novel');

  const detail = await ctx.getDetail('novel-1');
  assert.equal(detail.episodes.length, 1);

  const chapter = await ctx.getText(detail.episodes[0].url);
  assert.equal(chapter.title, 'Chapter 1: Beginning');
  assert.equal(chapter.html, '<p>Once upon a time.</p>');

  await assert.rejects(ctx.getText(''));
  console.log('template-novel tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
