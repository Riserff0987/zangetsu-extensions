#!/usr/bin/env node
/**
 * Validates index.json and every listed provider file against Zangetsu's
 * RepoSource, ProviderInfo, and ProviderSettingSchema rules.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadProvider } = require('../tests/_harness');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'index.json');
const VALID_TYPES = new Set(['anime', 'movie', 'manga', 'novel']);
const VALID_SETTING_TYPES = new Set(['bool', 'enum', 'multiEnum', 'text']);

function validateSettingEntry(entry, sourceId) {
  assert.equal(typeof entry, 'object', `${sourceId}: setting entry must be an object`);
  assert.ok(typeof entry.key === 'string' && entry.key.length > 0, `${sourceId}: setting missing key`);
  assert.ok(typeof entry.label === 'string' && entry.label.length > 0, `${sourceId}: setting "${entry.key}" missing label`);
  assert.ok(VALID_SETTING_TYPES.has(entry.type), `${sourceId}: setting "${entry.key}" invalid type "${entry.type}"`);

  if (entry.type === 'enum' || entry.type === 'multiEnum') {
    assert.ok(Array.isArray(entry.options) && entry.options.length > 0, `${sourceId}: setting "${entry.key}" requires non-empty options`);
    const values = new Set();
    for (const opt of entry.options) {
      assert.equal(typeof opt.value, 'string', `${sourceId}: setting "${entry.key}" option.value must be string`);
      assert.equal(typeof opt.label, 'string', `${sourceId}: setting "${entry.key}" option.label must be string`);
      values.add(opt.value);
    }
    if (entry.type === 'enum' && entry.default !== undefined) {
      assert.ok(values.has(entry.default), `${sourceId}: setting "${entry.key}" default "${entry.default}" not in options`);
    }
    if (entry.type === 'multiEnum' && entry.default !== undefined) {
      assert.ok(Array.isArray(entry.default), `${sourceId}: setting "${entry.key}" multiEnum default must be array`);
      for (const v of entry.default) {
        assert.ok(values.has(v), `${sourceId}: setting "${entry.key}" default value "${v}" not in options`);
      }
    }
  } else if (entry.type === 'bool' && entry.default !== undefined) {
    assert.equal(typeof entry.default, 'boolean', `${sourceId}: setting "${entry.key}" bool default must be boolean`);
  } else if (entry.type === 'text' && entry.default !== undefined) {
    assert.equal(typeof entry.default, 'string', `${sourceId}: setting "${entry.key}" text default must be string`);
  }
}

function main() {
  assert.ok(fs.existsSync(MANIFEST_PATH), 'index.json not found');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  assert.ok(typeof manifest.name === 'string' && manifest.name.trim(), 'manifest.name is required');
  assert.ok(typeof manifest.description === 'string', 'manifest.description must be a string');
  assert.ok(Array.isArray(manifest.sources) && manifest.sources.length > 0, 'manifest.sources must be a non-empty array');

  const seenIds = new Set();
  for (const src of manifest.sources) {
    assert.ok(typeof src.id === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(src.id), `Invalid source id: "${src.id}"`);
    assert.ok(!seenIds.has(src.id), `Duplicate source id: "${src.id}"`);
    seenIds.add(src.id);

    assert.ok(typeof src.name === 'string' && src.name.trim(), `${src.id}: missing name`);
    assert.ok(typeof src.version === 'string' && /^\d+\.\d+\.\d+/.test(src.version), `${src.id}: invalid version "${src.version}"`);
    assert.ok(VALID_TYPES.has(src.type), `${src.id}: invalid type "${src.type}"`);
    assert.ok(typeof src.lang === 'string' && src.lang.trim(), `${src.id}: missing lang`);
    assert.ok(typeof src.file === 'string' && src.file.trim(), `${src.id}: missing file`);
    if (src.nsfw !== undefined) assert.equal(typeof src.nsfw, 'boolean', `${src.id}: nsfw must be boolean`);

    if (!/^https?:\/\//i.test(src.file)) {
      const filePath = path.join(ROOT, src.file);
      assert.ok(fs.existsSync(filePath), `${src.id}: file not found: ${src.file}`);

      const { ctx } = loadProvider(filePath, { sourceId: src.id });
      assert.equal(typeof ctx.getInfo, 'function', `${src.id}: must define getInfo()`);
      assert.equal(typeof ctx.search, 'function', `${src.id}: must define search()`);
      assert.equal(typeof ctx.getDetail, 'function', `${src.id}: must define getDetail()`);

      if (src.type === 'anime' || src.type === 'movie') {
        assert.equal(typeof ctx.getVideoSources, 'function', `${src.id}: video source must define getVideoSources()`);
      } else if (src.type === 'novel') {
        assert.ok(
          typeof ctx.getText === 'function' || typeof ctx.getChapterContent === 'function',
          `${src.id}: novel source must define getText() or getChapterContent()`
        );
      } else if (src.type === 'manga') {
        assert.equal(typeof ctx.getPages, 'function', `${src.id}: manga source must define getPages()`);
      }

      const info = ctx.getInfo();
      assert.equal(info.name, src.name, `${src.id}: getInfo().name does not match index.json`);
      assert.equal(info.version, src.version, `${src.id}: getInfo().version does not match index.json`);
      assert.equal(info.type, src.type, `${src.id}: getInfo().type does not match index.json`);
      assert.equal(info.lang, src.lang, `${src.id}: getInfo().lang does not match index.json`);
      assert.ok(typeof info.baseUrl === 'string' && /^https?:\/\//i.test(info.baseUrl), `${src.id}: getInfo().baseUrl must be http(s) URL`);

      if (typeof ctx.getSettings === 'function') {
        const schema = ctx.getSettings();
        assert.ok(Array.isArray(schema), `${src.id}: getSettings() must return an array`);
        const keys = new Set();
        for (const entry of schema) {
          validateSettingEntry(entry, src.id);
          assert.ok(!keys.has(entry.key), `${src.id}: duplicate setting key "${entry.key}"`);
          keys.add(entry.key);
        }
      }
    }
  }

  console.log(`Manifest validation passed (${manifest.sources.length} sources).`);
}

main();
