/**
 * Builds the signed Windows installer on a Mac and publishes it for the app's
 * self-update: `npm run release`. With `--build-only` nothing leaves the Mac.
 * Raise the version first: `npm version patch --no-git-tag-version`.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPO = 'vlad-hoffman-ai/break-tracker-releases';
const TARGET = 'x86_64-pc-windows-msvc';
const KEY = join(homedir(), '.tauri/break-tracker.key');
const BUNDLE = `src-tauri/target/${TARGET}/release/bundle/nsis`;
// GitHub mangles Cyrillic in file names.
const INSTALLER = 'Break-Tracker-Setup.exe';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const buildOnly = process.argv.includes('--build-only');
const run = (cmd, args, env = {}) =>
  execFileSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });

if (!existsSync(KEY)) throw new Error(`Нет ключа подписи: ${KEY}`);
if (!buildOnly) {
  const published = execFileSync('gh', ['release', 'list', '--repo', REPO, '--json', 'tagName'], { encoding: 'utf8' });
  if (JSON.parse(published).some((r) => r.tagName === `v${version}`)) {
    throw new Error(`Версия ${version} уже выпущена. Поднимите номер: npm version patch --no-git-tag-version`);
  }
}

run('npm', ['test']);
// A leftover installer of another version must not be published by mistake.
rmSync(BUNDLE, { recursive: true, force: true });
run('npx', ['tauri', 'build', '--runner', 'cargo-xwin', '--target', TARGET, '--bundles', 'nsis'], {
  PATH: `/opt/homebrew/opt/llvm/bin:${process.env.PATH}`,
  // makensis crashes on the Cyrillic product name in the default C locale.
  LC_ALL: 'en_US.UTF-8',
  TAURI_SIGNING_PRIVATE_KEY: KEY,
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '',
});

const built = readdirSync(BUNDLE).find((f) => f.endsWith('-setup.exe'));
if (!built) throw new Error(`Установщик не найден в ${BUNDLE}`);
mkdirSync('release', { recursive: true });
copyFileSync(join(BUNDLE, built), `release/${INSTALLER}`);
writeFileSync('release/latest.json', JSON.stringify({
  version,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      url: `https://github.com/${REPO}/releases/download/v${version}/${INSTALLER}`,
      signature: readFileSync(join(BUNDLE, `${built}.sig`), 'utf8'),
    },
  },
}, null, 2));
console.log(`\nСобрано: release/${INSTALLER}, версия ${version}`);

if (!buildOnly) {
  run('gh', ['release', 'create', `v${version}`, `release/${INSTALLER}`, 'release/latest.json',
    '--repo', REPO, '--title', `Версия ${version}`, '--notes', `Установщик: ${INSTALLER}`, '--latest']);
}
