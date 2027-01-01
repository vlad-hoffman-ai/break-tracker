import { dialSvg, needleAngle } from './dial';

/** The two screens of the app. The previews are built from the same markup, so they cannot drift apart. */
export const READY = `
    <h1 class="title">Перерыв <small lang="ja">休憩</small></h1>
    <div class="kinds" role="radiogroup" aria-label="Длительность">
      <button role="radio" data-kind="15">15 минут</button>
      <button role="radio" data-kind="30">30 минут</button>
    </div>
    <button class="go" data-el="start" aria-label="Начать перерыв"><b>СТАРТ</b><span lang="ja">開始</span></button>`;

export const ACTIVE = `
    <p class="back-at">вернуться в <b data-el="backAt"></b></p>
    <div class="gauge" data-el="gauge" role="timer"></div>
    <button class="back" data-el="finish">Я вернулась</button>
    <button class="link" data-el="cancel">Отменить</button>`;

/** A still picture of a screen: looks real, but nothing in it reacts or is announced. */
function still(markup: string, prepare: (part: (selector: string) => HTMLElement) => void, dots = ''): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'stage still';
  stage.inert = true;
  stage.innerHTML = `${markup}<div class="dots">${dots}</div>`;
  prepare((selector) => stage.querySelector<HTMLElement>(selector)!);
  // The real screens are looked up by these attributes.
  for (const node of stage.querySelectorAll('[data-el], [data-kind]')) {
    node.removeAttribute('data-el');
    node.removeAttribute('data-kind');
  }
  return stage;
}

export function stillReady(): HTMLElement {
  return still(READY, (part) => part('[data-kind="15"]').setAttribute('aria-checked', 'true'));
}

export function stillBreak(): HTMLElement {
  return still(ACTIVE, (part) => {
    part('[data-el="backAt"]').textContent = '12:15';
    part('[data-el="gauge"]').innerHTML = dialSvg(15);
    part('[data-el="clock"]').textContent = '09:58';
    part('[data-el="caption"]').textContent = 'осталось';
    part('[data-el="needle"]').style.transform = `rotate(${needleAngle(5, 15)}deg)`;
    part('[data-el="cancel"]').remove();
  }, '<i class="dot used"></i><i class="dot now"></i><i class="dot big"></i><i class="dot"></i><i class="dot"></i>');
}
