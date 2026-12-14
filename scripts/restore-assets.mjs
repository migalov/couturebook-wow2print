import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreAssets } from '../lib/asset-restore.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const result = await restoreAssets(root, { onProgress: console.log });
if (result.missing) console.log(`Восстановлено ресурсов: ${result.restored}/${result.missing}`);
if (result.failures.length) {
  console.error(`Не удалось загрузить ресурсов: ${result.failures.length}`);
  for (const failure of result.failures.slice(0, 10)) console.error(`${failure.url}: ${failure.error}`);
  console.error('Проверьте доступ к интернету и выполните npm.cmd run assets:restore повторно. Страницы могут отображаться без части ресурсов.');
  if (!process.argv.includes('--startup')) process.exitCode = 1;
}
