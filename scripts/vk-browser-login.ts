import { resolve } from 'node:path';
import { launchVkBrowser, vkTestWall } from '../server/vk-browser.ts';

const dataDir = resolve(process.env.DATA_DIR ?? './data');
const context = await launchVkBrowser(dataDir, false);
const closed = new Promise<void>(resolve => context.once('close', () => resolve()));
try {
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(vkTestWall, { waitUntil: 'domcontentloaded' });
  console.log('Sign in to VK using the dedicated Edge window, then close that window.');
  await closed;
} finally {
  await context.close();
}
