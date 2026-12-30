// @ts-check
/** @namespace Pde_Desk_Web_Browser_menu @description Keeps the shared navigation menu in sync with link selection. */
const menu = /** @type {HTMLDetailsElement|null} */ (document.querySelector('.desk-menu'));
if (!menu) throw Error('Desk navigation menu is missing');
const trigger = menu.querySelector('summary');
if (!trigger) throw Error('Desk navigation trigger is missing');
const updateName = () => trigger.setAttribute('aria-label', menu.open ? 'Close navigation' : 'Open navigation');
menu.addEventListener('toggle', updateName);
updateName();
menu.addEventListener('click', event => {
    if (/** @type {Element|null} */ (event.target)?.closest('nav a[href]')) {
        menu.open = false;
        if (event.detail === 0) trigger.focus();
    }
});
menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        trigger.focus();
    }
});
