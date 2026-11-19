# Break Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Windows-программа с одной большой кнопкой: ручной старт перерыва на 15 или 30 минут, обратный отсчёт, звук на нуле, счёт перебора, журнал дня.

**Architecture:** Вся логика — чистые функции от `(state, now)` в `src/core`, без таймеров и без окна; время всегда считается от сохранённого момента старта. Интерфейс — одна страница, перерисовывается раз в 250 мс. Всё, что зависит от оболочки (трей, поверх окон, момент сигнала), спрятано за интерфейсом `Platform` с двумя реализациями: браузерной (для разработки) и Tauri, где за моментом сигнала следит поток на Rust, а не таймер страницы.

**Tech Stack:** Tauri 2, Rust, TypeScript, Vite, Vitest, Web Audio. Без UI-фреймворка.

**Spec:** `docs/2026-11-19-break-tracker-design.md`

## Global Constraints

- Длительности: 15 и 30 минут. Дневной набор для точек: четыре по 15 и один на 30. Лимит не блокирует.
- Подстановка типа: третий перерыв дня — 30, если 30-минутного сегодня ещё не было; иначе 15.
- Предупреждение за 60 с до конца; основной сигнал на нуле (3–4 с, один раз); напоминания на +1, +2, +3, +4, +5 мин перебора.
- «Отменить» доступно первые 60 с перерыва.
- Граница дня — 05:00 местного времени. Перерыв относится ко дню, в который начался.
- Оставшееся время = `startedAt + длительность − now`. Никаких счётчиков тиков.
- Состояние пишется на диск при каждом изменении.
- Окно 280×380, не меняет размер, по умолчанию поверх остальных. Крестик прячет в трей.
- На нуле окно показывается без перехвата клавиатурного фокуса.
- Весь текст интерфейса на русском. Сеть не используется.
- Вид черновой и нейтральный: дизайн — отдельный этап, но разметка и стили должны легко заменяться (вся вёрстка в `src/ui`, цвета — CSS-переменные).
- Отступление от описания, согласовать при ревью плана: на этом этапе звуки синтезируются Web Audio (три тона), а не лежат файлами; файлы появятся вместе с дизайном. `playSound(kind)` — единственная точка замены.

## Review Focus

1. Часы переведены назад во время перерыва (`now < startedAt`) → остаток не больше полной длительности, прогресс 0, без отрицательных значений. Тест в Task 1.
2. Повреждённые или старого формата данные на диске → программа стартует с пустым состоянием, не падает. Тест в Task 2.
3. Двойной клик по кнопке старта → одна запись, не две. Тест в Task 1.
4. После сна или перезапуска просрочено сразу несколько сигналов → звучит один (самый поздний из просроченных), не очередь из шести. Тест в Task 2.
5. Повторный запуск exe при работающей программе → открывается уже запущенное окно, второго таймера нет. Проверка в Task 4.

## File Structure

```
index.html
package.json, tsconfig.json, vite.config.ts
src/core/types.ts      типы состояния
src/core/day.ts        граница дня
src/core/session.ts    старт, финиш, отмена, подстановка типа, view
src/core/alerts.ts     расписание сигналов и выбор просроченных
src/storage.ts         чтение и запись состояния с проверкой
src/sound.ts           три звука на Web Audio
src/platform/index.ts  интерфейс Platform и выбор реализации
src/platform/browser.ts
src/platform/tauri.ts
src/ui/render.ts       три экрана, журнал, настройки
src/ui/styles.css
src/main.ts            сборка всего вместе
tests/*.test.ts
src-tauri/             оболочка: трей, окно, поток-сторож
```

---

### Task 1: Каркас проекта и ядро логики

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`
- Create: `src/core/types.ts`, `src/core/day.ts`, `src/core/session.ts`
- Test: `tests/day.test.ts`, `tests/session.test.ts`

**Interfaces — Produces:**

```ts
// types.ts
export type BreakKind = 15 | 30;
export interface BreakRecord { id: string; kind: BreakKind; startedAt: number; endedAt: number | null }
export interface Settings { volume: number; soundOn: boolean; alwaysOnTop: boolean } // volume 0..1
export interface AppState { records: BreakRecord[]; settings: Settings }
export const DEFAULT_STATE: AppState; // records: [], volume 0.7, soundOn true, alwaysOnTop true

// day.ts
export function dayKey(ms: number): string; // 'YYYY-MM-DD' местного дня со сдвигом на 5 часов

// session.ts
export const CANCEL_WINDOW_MS = 60_000;
export function durationMs(kind: BreakKind): number;
export function activeRecord(s: AppState): BreakRecord | null;
export function todayRecords(s: AppState, now: number): BreakRecord[]; // по dayKey(startedAt)
export function suggestKind(s: AppState, now: number): BreakKind;
export function startBreak(s: AppState, kind: BreakKind, now: number): AppState; // при активном перерыве возвращает s
export function finishBreak(s: AppState, now: number): AppState;
export function cancelBreak(s: AppState, now: number): AppState; // вне окна отмены возвращает s
export interface View {
  phase: 'ready' | 'running' | 'overrun';
  kind: BreakKind;        // подсказанный тип в ready, тип идущего перерыва иначе
  remainingMs: number;    // 0 в overrun и ready
  overrunMs: number;      // 0 вне overrun
  progress: number;       // 0..1 прошедшая доля
  canCancel: boolean;
  used15: number; used30: number; // за сегодня, включая идущий
}
export function view(s: AppState, now: number): View;
export function formatClock(ms: number): string; // 'mm:ss', округление секунд вверх для остатка
```

Все функции чистые: состояние не мутируется, возвращается новое.

- [ ] **Step 1:** `git init`; каркас Vite (vanilla-ts) и Vitest; `npm test` запускает `vitest run`.
- [ ] **Step 2: Написать падающие тесты** `tests/day.test.ts`:
  - `dayKey` для 04:59 20 ноября равен ключу 19 ноября; для 05:00 20 ноября — ключу 20 ноября.
- [ ] **Step 3: Написать падающие тесты** `tests/session.test.ts`:
  - `suggestKind`: 0 записей → 15; 2 записи по 15 → 30; 2 записи, одна из них 30 → 15; 3 записи без 30 → 15; вчерашние записи не учитываются.
  - `startBreak` дважды подряд → одна запись (Review Focus 3).
  - `view` через 14:00 после старта 15-минутного: `phase 'running'`, `remainingMs 60_000`, `canCancel false`.
  - `view` через 16:20: `phase 'overrun'`, `overrunMs 80_000`, `remainingMs 0`.
  - `view` при `now = startedAt − 5000`: `remainingMs 900_000`, `progress 0` (Review Focus 1).
  - `cancelBreak` на 59-й секунде убирает запись; на 61-й возвращает то же состояние.
  - `finishBreak` на 10-й минуте: `endedAt` выставлен, `view.phase 'ready'`, `used15 1`.
  - Перерыв, начатый в 04:50 и идущий в 05:10, остаётся активным, `view.phase 'running'`.
  - `formatClock(59_001) === '01:00'`, `formatClock(0) === '00:00'`.
- [ ] **Step 4:** `npm test` → FAIL (модулей нет).
- [ ] **Step 5:** Реализовать `types.ts`, `day.ts`, `session.ts`. `id` — `crypto.randomUUID()`.
- [ ] **Step 6:** `npm test` → PASS.
- [ ] **Step 7:** Commit `feat: core break logic`.

### Task 2: Расписание сигналов и хранение

**Files:**
- Create: `src/core/alerts.ts`, `src/storage.ts`
- Test: `tests/alerts.test.ts`, `tests/storage.test.ts`

**Interfaces:**
- Consumes: `BreakRecord`, `AppState`, `DEFAULT_STATE`, `durationMs` из Task 1.
- Produces:

```ts
// alerts.ts
export type AlertKind = 'warn' | 'end' | 'remind';
export interface Alert { atMs: number; kind: AlertKind }
export function alertSchedule(r: BreakRecord): Alert[]; // 7 штук по возрастанию: warn, end, remind×5
// Из тех, что наступили в (afterMs, now], вернуть только самый поздний; если нет — null.
export function dueAlert(schedule: Alert[], afterMs: number, now: number): Alert | null;

// storage.ts
export const STORAGE_KEY = 'break-tracker/v1';
export function parseState(raw: string | null): AppState; // любое невалидное → DEFAULT_STATE
export function loadState(): AppState;                    // localStorage + parseState + отбросить записи старше 7 дней
export function saveState(s: AppState): void;
```

- [ ] **Step 1: Падающие тесты** `tests/alerts.test.ts`:
  - Для 15-минутного со `startedAt = 0`: `atMs` равны `840_000, 900_000, 960_000, 1_020_000, 1_080_000, 1_140_000, 1_200_000`, виды `warn, end, remind×5`.
  - `dueAlert(schedule, 0, 850_000)` → `warn`; `dueAlert(schedule, 850_000, 870_000)` → `null`.
  - `dueAlert(schedule, 0, 1_100_000)` → один `remind` с `atMs 1_080_000` (Review Focus 4).
- [ ] **Step 2: Падающие тесты** `tests/storage.test.ts`:
  - `parseState(null)`, `parseState('{')`, `parseState('{"records":"x"}')`, запись с `kind: 20` → во всех случаях `DEFAULT_STATE` (Review Focus 2).
  - Валидное состояние проходит `parseState(JSON.stringify(s))` без изменений.
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4:** Реализовать оба модуля.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: alert schedule and storage`.

### Task 3: Интерфейс и звук в браузере

**Files:**
- Create: `src/sound.ts`, `src/platform/index.ts`, `src/platform/browser.ts`, `src/ui/render.ts`, `src/ui/styles.css`, `src/main.ts`
- Modify: `index.html`

**Interfaces:**
- Consumes: всё из Task 1 и 2.
- Produces:

```ts
// sound.ts
export function playSound(kind: AlertKind, volume: number): void;
// warn: один мягкий тон ~0.4 с; end: мелодия из трёх нот ~3.5 с; remind: два коротких тона ~0.6 с.
// AudioContext создаётся при первом клике пользователя и переиспользуется.

// platform/index.ts
export interface Platform {
  // Сообщить оболочке об идущем перерыве (null — перерыва нет). Оболочка сама
  // вызовет onAlert в нужные моменты и обновит подсказку трея.
  setBreak(info: { endsAtMs: number; schedule: Alert[] } | null): void;
  onAlert(cb: (a: Alert) => void): void;
  setAlwaysOnTop(on: boolean): void;
}
export function getPlatform(): Platform; // Tauri, если есть window.__TAURI_INTERNALS__, иначе браузерная

// ui/render.ts
export interface Handlers {
  onStart(kind: BreakKind): void; onFinish(): void; onCancel(): void;
  onSettings(patch: Partial<Settings>): void;
}
export function mount(root: HTMLElement, h: Handlers): (s: AppState, now: number) => void; // возвращает функцию перерисовки
```

`browser.ts`: `setInterval` 500 мс, вызывает `dueAlert(schedule, lastCheck, Date.now())`; `setAlwaysOnTop` — пустая.

`main.ts`: загрузка состояния; каждое действие → новое состояние → `saveState` → `platform.setBreak(...)` → перерисовка; перерисовка также по `setInterval` 250 мс. На `onAlert` — `playSound`, если `soundOn`. При запуске с идущим перерывом, у которого ноль уже прошёл, — один раз сыграть `end` и передать в `setBreak` только будущие сигналы.

Экраны (тексты фиксированы):
- Готова: переключатель «15 мин / 30 мин» (выбран `view.kind`), кнопка «Начать перерыв», точки (4 малые, 1 большая; сверх лимита — подпись «+N»).
- На перерыве: `formatClock(remainingMs)`, кольцо прогресса (SVG), «Я вернулась», ссылка «Отменить» при `canCancel`.
- Перебор: `'+' + formatClock(overrunMs)`, акцентный цвет, «Я вернулась».
- Журнал (по клику на точки): строки вида «15 мин · 13:30–13:45» и «· перебор 2 мин», если был; идущий — «13:30–…»; пусто — «Сегодня перерывов ещё не было».
- Настройки (иконка-шестерёнка): «Звук», «Громкость», «Поверх всех окон». При изменении громкости проигрывается `warn` как образец.

- [ ] **Step 1:** Реализовать `sound.ts`, `platform/*`, `ui/*`, `main.ts`.
- [ ] **Step 2:** `npm test` → PASS; `npx tsc --noEmit` → без ошибок.
- [ ] **Step 3: Проверка в браузере** (`npm run dev`). Для скорости — параметр `?speed=60` в адресе (только в dev-сборке; умножает ход времени, минута идёт секунду). Пройти: старт 15 → предупреждение → сигнал → перебор с напоминаниями → «Я вернулась» → точка закрашена; третий перерыв подсказан как 30; отмена в первую минуту; журнал; перезагрузка страницы посреди перерыва сохраняет отсчёт; перезагрузка после нуля сразу открывает перебор со звуком после первого клика.
- [ ] **Step 4:** Commit `feat: browser UI and sounds`.

### Task 4: Оболочка Tauri

**Files:**
- Create: `src-tauri/` (`Cargo.toml`, `tauri.conf.json`, `capabilities/default.json`, `src/main.rs`, `src/lib.rs`, `src/watcher.rs`, `icons/`)
- Create: `src/platform/tauri.ts`
- Modify: `package.json` (скрипты `tauri dev`, `tauri build`)

**Interfaces:**
- Consumes: `Platform`, `Alert` из Task 3.
- Produces (Rust-команды и событие):

```
set_break(ends_at_ms: Option<i64>, schedule: Vec<AlertDto{at_ms: i64, kind: String}>)
set_always_on_top(on: bool)
событие "alert-due" с полезной нагрузкой AlertDto
```

Решения:
- `tauri.conf.json`: окно 280×380, `resizable: false`, `alwaysOnTop: true`, `maximizable: false`, заголовок «Перерыв». Цели сборки: `nsis` (установка в профиль пользователя, без прав администратора) и отдельный переносимый exe.
- `tauri-plugin-single-instance`: при втором запуске показать и сфокусировать существующее окно (Review Focus 5).
- Закрытие окна: перехватить `CloseRequested`, `prevent_close`, `hide()`.
- Трей: левый клик показывает окно; меню «Открыть», «Выход».
- `watcher.rs`: один поток, цикл раз в 500 мс по системным часам (не по накопленным задержкам, чтобы пережить сон). Каждый проход: обновить подсказку трея («Перерыв: 12:47», «Перебор: +01:20» или «Перерыв» без активного); найти сигналы, наступившие с прошлого прохода, взять самый поздний, отправить `alert-due`. Для `end` дополнительно показать окно без активации: на Windows — `ShowWindow(hwnd, SW_SHOWNOACTIVATE)` через крейт `windows` под `#[cfg(windows)]`, на остальных — обычный `show()`.
- Логика «самый поздний из наступивших» — чистая функция `latest_due(schedule, after_ms, now_ms) -> Option<AlertDto>` с юнит-тестами на те же три случая, что `dueAlert` в Task 2.
- Данные остаются в `localStorage` веб-части: Tauri хранит его в профиле пользователя, выход и перезапуск его не стирают.

- [ ] **Step 1:** Написать падающие тесты `latest_due` в `watcher.rs`; `cargo test` → FAIL.
- [ ] **Step 2:** Реализовать оболочку и `src/platform/tauri.ts`.
- [ ] **Step 3:** `cargo test` → PASS; `npm test` → PASS.
- [ ] **Step 4: Проверка на Mac** (`npm run tauri dev`): окно, трей, скрытие по крестику, сигнал при скрытом окне приходит вовремя (с `?speed=60`), подсказка трея идёт, второй запуск не создаёт второе окно, выход и запуск посреди перерыва сохраняют отсчёт.
- [ ] **Step 5:** Commit `feat: tauri shell with tray and watcher`.

### Task 5: Сборка под Windows и приёмка

**Files:**
- Create: `docs/windows-build.md` (шаги сборки в Parallels), `docs/acceptance-checklist.md`

- [ ] **Step 1:** Описать в `docs/windows-build.md`: что поставить в Windows (Node LTS, Rust через rustup, Microsoft C++ Build Tools), команды `rustup target add x86_64-pc-windows-msvc`, `npm ci`, `npm run tauri build -- --target x86_64-pc-windows-msvc`, где лежат установщик и exe.
- [ ] **Step 2:** Собрать в Parallels, приложить вывод сборки.
- [ ] **Step 3: Пройти `docs/acceptance-checklist.md` в Windows** на реальном времени (без ускорения):
  - все сценарии из Task 3 Step 3;
  - окно в трее → сигнал на нуле звучит вовремя (допуск 2 с), окно всплывает, набор текста в Блокноте при этом не прерывается;
  - окно в трее больше 6 минут → напоминания перебора всё ещё приходят (проверка, что замедление фоновых страниц не глушит звук);
  - сон Windows посреди перерыва, пробуждение после нуля → один сигнал и честный перебор;
  - «Выход» из трея посреди перерыва и повторный запуск → отсчёт сохранён;
  - установка без прав администратора; запуск переносимого exe.
- [ ] **Step 4:** Если звук при скрытом окне опаздывает или пропадает — перенести воспроизведение в Rust (`rodio`, те же три звука как WAV в ресурсах), повторить Step 3.
- [ ] **Step 5:** Commit `docs: windows build and acceptance`.
