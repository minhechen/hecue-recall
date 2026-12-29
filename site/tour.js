'use strict';
const picker = document.querySelector('.switch');
document.addEventListener('click',event => {
  if (!picker.contains(event.target)) picker.open = false;
});
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && picker.open) {
    picker.open = false;
    picker.querySelector('summary').focus();
  }
});
const steps = Array.from(document.querySelectorAll('[aria-controls]'));
const next = document.querySelector('[data-next]');
function select(active) {
  for (const step of steps) {
    const selected = step === active;
    step.setAttribute('aria-pressed', String(selected));
    document.getElementById(step.getAttribute('aria-controls')).hidden = !selected;
  }
  next.firstChild.textContent = active === steps[0] ? next.dataset.next : next.dataset.again;
}
for (const step of steps) step.onclick = () => select(step);
next.onclick = () => select(steps.find(step => step.getAttribute('aria-pressed') === 'false'));

const state = document.querySelector('.state');
let reset;
for (const button of document.querySelectorAll('[data-copy]')) {
  button.onclick = async () => {
    const code = button.previousElementSibling;
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(code.textContent);
      state.textContent = state.dataset.copied;
    } catch {
      window.getSelection().selectAllChildren(code);
      state.textContent = state.dataset.manual;
    }
    reset = setTimeout(() => { state.textContent = ''; }, 3000);
  };
}
