import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, errors } from 'playwright-core';
import { loadConfig } from '../server/config.ts';
import { DraftStore } from '../server/store.ts';
import { Publisher } from '../server/publisher.ts';
import { browserPublishTransport, publishOnTestWall, vkTestWall } from '../server/vk-browser.ts';
import { initialBrief } from '../shared/contracts.ts';

test('browser publishing requires a password and the test community', () => {
  const env = { VK_BROWSER_PUBLISH: 'true', ADMIN_PASSWORD: 'test-admin-password' };
  assert.throws(() => loadConfig({ ...env, VK_GROUP_ID: '157438856' }), /243851241/);
  assert.throws(() => loadConfig({ ...env, VK_GROUP_ID: '243851241', ADMIN_PASSWORD: '' }), /ADMIN_PASSWORD/);
  assert.equal(loadConfig({ ...env, VK_GROUP_ID: '243851241' }).browserPublish, true);
});

test('an uncertain browser publication cannot be sent twice', async () => {
  const store = new DraftStore(':memory:');
  try {
    const draft = store.create({ ...initialBrief, topic: 'Test posting' }, {
      title: 'Test', body: 'Technical test', hashtags: [], coverTitle: 'Test', coverSubtitle: '', source: 'demo',
    });
    let count = 0;
    const publisher = new Publisher(store, {
      canRetryUncertain: false,
      async publish() { count++; throw new Error('Browser closed after submit'); },
    });
    const { token } = publisher.confirm(draft.id, draft.revision);
    await assert.rejects(publisher.publish(draft.id, token), { code: 'publication_uncertain' });
    assert.throws(() => publisher.confirm(draft.id, draft.revision), { code: 'publication_review_required' });
    assert.equal(count, 1);
  } finally {
    store.close();
  }
});

test('a temporary Edge startup failure retries once and identifies an occupied profile', async () => {
  const store = new DraftStore(':memory:');
  try {
    const draft = store.create({ ...initialBrief, topic: 'Test posting' }, {
      title: 'Test', body: 'Technical test', hashtags: [], coverTitle: 'Test', coverSubtitle: '', source: 'demo',
    });
    let attempts = 0;
    const transport = browserPublishTransport('test-profile', async () => {
      attempts++;
      if (attempts === 1) throw new errors.TimeoutError('Edge startup timed out');
      throw new Error('Browser closed: <process did exit: exitCode=21, signal=null>');
    });
    await assert.rejects(transport.publish(draft), { code: 'vk_preparation_error', message: /профиль Edge занят/i });
    assert.equal(attempts, 2);
  } finally {
    store.close();
  }
});

const wallFixture = `<!doctype html>
<meta charset="utf-8">
<a href="/club243851241?act=edit">Управление</a>
<button id="create">Создать</button>
<button id="post" hidden>Пост</button>
<dialog id="editor" aria-label="Новый пост">
  <textarea aria-label="Напишите что-нибудь..."></textarea>
  <input type="file" accept="video/*,image/jpeg,image/png" hidden>
  <input type="file" hidden>
  <button id="next">Далее</button>
</dialog>
<dialog id="settings" aria-label="Настройки">
  <label style="position:relative;display:inline-block">
    <input id="story" type="checkbox" checked role="switch" aria-checked="true">
    <span style="position:absolute;inset:0" aria-hidden="true"></span>Опубликовать в истории
  </label>
  <button id="send">Опубликовать</button>
</dialog>
<main></main>
<script>
  const $ = (selector) => document.querySelector(selector);
  $('#create').onclick = () => { $('#post').hidden = false; };
  $('#post').onclick = () => { $('#editor').showModal(); };
  $('input').onchange = () => {
    const img = document.createElement('img');
    img.src = URL.createObjectURL($('input').files[0]);
    $('#editor').append(img);
  };
  $('#next').onclick = () => { $('#editor').close(); $('#settings').showModal(); };
  $('#story').onkeydown = event => { if (event.code === 'Space') event.preventDefault(); };
  $('#story').onchange = () => { $('#story').setAttribute('aria-checked', String($('#story').checked)); };
  $('#send').onclick = () => {
    if ($('#story').getAttribute('aria-checked') !== 'false' || !$('input').files.length) return;
    $('#settings').close();
    const post = document.createElement('article');
    post.dataset.postId = '-243851241_42';
    const [title, ...lines] = $('textarea').value.split('\\n');
    const emoji = document.createElement('img');
    emoji.className = 'emoji';
    emoji.alt = '📅';
    post.append(emoji, title.slice(emoji.alt.length));
    for (const line of lines) post.append(document.createElement('br'), line);
    const permalink = document.createElement('a');
    permalink.href = '/wall-243851241_42';
    permalink.textContent = 'Ссылка на запись';
    post.append(permalink);
    $('main').append(post);
  };
</script>`;

test('the browser attaches a PNG, disables stories, and returns the new wall link', async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.route(vkTestWall, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: wallFixture }));
    const cover = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1sAAAAASUVORK5CYII=', 'base64');
    const result = await publishOnTestWall(page, '📅 Тестовая запись\n\nС обложкой', cover);
    assert.deepEqual(result, { postId: 42, url: 'https://vk.ru/wall-243851241_42' });
  } finally {
    await browser.close();
  }
});
