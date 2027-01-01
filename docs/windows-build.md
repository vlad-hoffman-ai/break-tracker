# Сборка под Windows

Обычный путь — сборка и выпуск прямо с Mac, одной командой: `docs/updates.md`. Ниже запасной способ, в Parallels.

Делается один раз; повторные сборки — только последние две команды.

## Что поставить в Windows

1. **Node.js LTS** — https://nodejs.org (установщик, всё по умолчанию).
2. **Microsoft C++ Build Tools** — https://visualstudio.microsoft.com/visual-cpp-build-tools/ . В установщике отметить «Разработка классических приложений на C++».
3. **Rust** — https://rustup.rs (скачать `rustup-init.exe`, всё по умолчанию).
4. **WebView2** в Windows 10/11 уже есть, ставить не нужно.

После установки открыть новое окно PowerShell, чтобы подхватились пути.

## Сборка

Папку проекта удобнее всего открыть из Windows как общую папку Mac (Parallels показывает её как сетевой диск) и скопировать на диск `C:`: сборка с сетевого диска работает медленно и иногда падает.

```powershell
cd C:\break-tracker
rustup target add x86_64-pc-windows-msvc
npm ci
npm run tauri build -- --target x86_64-pc-windows-msvc
```

Цель `x86_64` указана явно: если Mac на Apple Silicon, Windows в Parallels работает на ARM, а программа нужна для обычного компьютера Intel/AMD. На ARM-Windows такая сборка тоже запускается (через встроенную эмуляцию), так что проверять можно там же.

Первая сборка занимает 5–10 минут.

Без ключа подписи сборка в конце сообщит об ошибке подписи обновления. Установщик к этому моменту уже готов, но для автообновления он не подойдёт.

## Что получится

- Установщик: `src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\Перерыв_<версия>_x64-setup.exe` — ставится в профиль пользователя, права администратора не нужны.
- Переносимый exe: `src-tauri\target\x86_64-pc-windows-msvc\release\break-tracker.exe` — запускается без установки.

При первом запуске Windows покажет синее окно SmartScreen, потому что программа без платной подписи: «Подробнее» → «Выполнить в любом случае».

## Проверка

Пройти `docs/acceptance-checklist.md`.

## Сборка на Mac (без Windows)

Собирает и установщик, и переносимый exe. Раньше `makensis` на Mac падал: он не переносит кириллицу в названии при локали `C`, поэтому `scripts/release.mjs` задаёт `LC_ALL=en_US.UTF-8`.

Один раз поставить:

```bash
brew install llvm makensis
cargo install --locked cargo-xwin
rustup target add x86_64-pc-windows-msvc
```

Установщик собирает `npm run release -- --build-only`. Только переносимый exe:

```bash
PATH="/opt/homebrew/opt/llvm/bin:$PATH" npm run tauri build -- --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
```

Результат: `src-tauri/target/x86_64-pc-windows-msvc/release/break-tracker.exe`. При первом запуске `cargo-xwin` скачивает библиотеки Windows SDK и принимает лицензию Microsoft на их использование.
