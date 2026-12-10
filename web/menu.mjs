// @ts-check
/** @namespace Pde_Desk_Web_Browser_menu @description Keeps the shared navigation menu in sync with link selection. */
const menu = /** @type {HTMLDetailsElement|null} */ (document.querySelector('.desk-menu'));
if (!menu) throw Error('Desk navigation menu is missing');
menu.addEventListener('click', event => {
    if (/** @type {Element|null} */ (event.target)?.closest('nav a[href]')) {
        menu.open = false;
        if (event.detail === 0) menu.querySelector('summary')?.focus();
    }
});
