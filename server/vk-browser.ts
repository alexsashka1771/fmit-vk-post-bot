import { chromium, errors } from 'playwright-core';
import type { BrowserContext, Page } from 'playwright-core';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { composePost } from '../shared/contracts.ts';
import { vkTestGroupId } from './config.ts';
import { renderDraftCover } from './cover.ts';
import { AppError } from './errors.ts';
import type { PublishTransport } from './publisher.ts';

export const vkTestWall = 'https://vk.ru/club' + vkTestGroupId;

export function launchVkBrowser(dataDir: string, headless: boolean) {
  return chromium.launchPersistentContext(join(dataDir, 'vk-browser-profile'), {
    channel: 'msedge', headless, locale: 'ru-RU', timeout: 30000,
  });
}

export function readWallPosts(page: Page) {
  return page.evaluate(groupId => {
    const postSelector = '[data-post-id], [id^="post-"], article, [role="article"], .post, .feed_row';
    const postIdPattern = new RegExp('(?:^|wall|post)-' + groupId + '_(\\d+)(?!\\d)');
    const emojiSelector = 'img.emoji[alt]';
    const reader = {
      text(node: Node): string {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
        if (!(node instanceof HTMLElement)) return '';
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return '';
        if (node instanceof HTMLImageElement && node.matches(emojiSelector)) return node.alt;
        if (node instanceof HTMLBRElement) return '\n';
        const text = node.querySelector(emojiSelector)
          ? Array.from(node.childNodes, child => reader.text(child)).join('')
          : node.innerText;
        return /^(block|flex|grid|list-item|table)/.test(style.display) ? '\n' + text + '\n' : text;
      },
    };
    const posts = new Map<number, string>();
    for (const element of document.querySelectorAll<HTMLElement>('[data-post-id], [id^="post-"], a[href*="wall"]')) {
      const address = element instanceof HTMLAnchorElement ? element.href : '';
      if (address && new URL(address).origin !== location.origin) continue;
      const match = (element.dataset.postId ?? (address || element.id)).match(postIdPattern);
      const card = element.closest<HTMLElement>(postSelector);
      if (!match || !card) continue;
      const id = Number(match[1]);
      if (!posts.has(id)) posts.set(id, reader.text(card));
    }
    return Array.from(posts, ([id, text]) => ({ id, text }));
  }, vkTestGroupId);
}

async function waitFor<T>(read: () => Promise<T | undefined>, timeout: number) {
  const deadline = Date.now() + timeout;
  do {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise(resolve => setTimeout(resolve, 300));
  } while (Date.now() < deadline);
  throw new Error('VK did not display the expected result.');
}

export async function publishOnTestWall(page: Page, text: string, cover: Buffer) {
  page.setDefaultTimeout(12000);
  let clicked = false;
  let preparationError = 'Не удалось открыть тестовую стену. Проверьте вход и права в отдельном профиле Edge.';
  try {
    await page.goto(vkTestWall, { waitUntil: 'domcontentloaded', timeout: 16000 });
    const management = page.getByRole('link', { name: 'Управление', exact: true });
    await management.waitFor({ state: 'visible' });
    if (new URL(await management.getAttribute('href') ?? '', page.url()).href !== vkTestWall + '?act=edit') {
      throw new Error('VK did not open the designated test community.');
    }
    const existing = new Set((await readWallPosts(page)).map(post => post.id));
    preparationError = 'Не удалось открыть редактор поста ВК.';
    await page.getByRole('button', { name: 'Создать', exact: true }).click();
    await page.getByRole('button', { name: 'Пост', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Новый пост', exact: true });
    await editor.getByRole('textbox', { name: 'Напишите что-нибудь...', exact: true }).fill(text);

    preparationError = 'ВК не показал обложку в редакторе. Пост не отправлен.';
    const images = editor.locator('img:visible');
    const imageSources = () => images.evaluateAll(elements => elements
      .filter((element): element is HTMLImageElement => element instanceof HTMLImageElement && element.complete && element.naturalWidth > 0)
      .map(element => element.currentSrc || element.src));
    const existingImages = new Set(await imageSources());
    await editor.locator('input[type="file"][accept*="image/png"]')
      .setInputFiles({ name: 'fmit-cover.png', mimeType: 'image/png', buffer: cover });
    await waitFor(async () => (await imageSources()).find(source => source && !existingImages.has(source)), 15000);
    preparationError = 'Не удалось подготовить отправку только на стену ВК.';
    await editor.getByRole('button', { name: 'Далее', exact: true }).click();
    const settings = page.getByRole('dialog', { name: 'Настройки', exact: true });
    const stories = settings.getByRole('switch', { name: /Опубликовать в истории/ });
    await stories.waitFor({ state: 'visible' });
    if (await stories.getAttribute('aria-checked') === 'true') await stories.locator('xpath=ancestor::label[1]').click();
    await stories.and(page.locator('[aria-checked="false"]')).waitFor({ state: 'visible' });
    const publishButton = settings.getByRole('button', { name: 'Опубликовать', exact: true });
    await publishButton.click({ trial: true });
    clicked = true;
    await publishButton.click();
    await settings.waitFor({ state: 'hidden' });

    const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
    const expected = normalize(text);
    const newPost = async () => (await readWallPosts(page)).find(post => !existing.has(post.id) && normalize(post.text).includes(expected));
    const immediate = await newPost();
    if (!immediate) await page.goto(vkTestWall, { waitUntil: 'domcontentloaded', timeout: 16000 });
    const result = immediate ?? await waitFor(newPost, 15000);
    return { postId: result.id, url: 'https://vk.ru/wall-' + vkTestGroupId + '_' + result.id };
  } catch (error) {
    if (clicked) throw error;
    throw new AppError(preparationError, 503, 'vk_preparation_error');
  }
}

function browserStartupFailure(error: unknown) {
  if (error instanceof errors.TimeoutError) return 'timeout';
  // Chromium reports exit code 21 when the persistent profile is in use.
  if (error instanceof Error && /process did exit: exitCode=21\b/.test(error.message)) return 'busy';
  return 'other';
}

export function browserPublishTransport(dataDir: string, launch = launchVkBrowser): PublishTransport {
  let busy = false;
  return {
    canRetryUncertain: false,
    async publish(draft) {
      if (busy) throw new AppError('Дождитесь завершения другой публикации в ВК.', 409, 'vk_preparation_error');
      busy = true;
      let context: BrowserContext | undefined;
      try {
        context = await launch(dataDir, true).catch(async error => {
          if (browserStartupFailure(error) === 'other') throw error;
          await delay(750);
          return launch(dataDir, true);
        });
        const page = context.pages()[0] ?? await context.newPage();
        return await publishOnTestWall(page, composePost(draft), await renderDraftCover(draft));
      } catch (error) {
        if (context) throw error;
        const reason = browserStartupFailure(error);
        console.warn('VK Edge startup failed:', reason);
        const message = reason === 'busy'
          ? 'Профиль Edge занят. Закройте отдельное окно входа в ВК и дождитесь завершения другой отправки.'
          : reason === 'timeout'
            ? 'Edge не успел запуститься. Пост не отправлен, можно повторить.'
            : 'Не удалось запустить Edge на домашнем ПК. Пост не отправлен.';
        throw new AppError(message, 503, 'vk_preparation_error');
      } finally {
        try {
          await context?.close();
        } catch {
          // The publication outcome is independent of browser shutdown.
        } finally {
          busy = false;
        }
      }
    },
  };
}
