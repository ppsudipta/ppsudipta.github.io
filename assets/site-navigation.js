/* Shared responsive menu and keyboard-accessible site search. */
(() => {
  "use strict";
    const mobileMenu = document.getElementById('navToggle');
    const mainNav = document.getElementById('mainNav');
    function setMenu(open) {
      mainNav.classList.toggle('open', open);
      mobileMenu.setAttribute('aria-expanded', String(open));
      mobileMenu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      mobileMenu.textContent = open ? 'Close' : 'Menu';
    }
    mobileMenu.addEventListener('click', () => setMenu(!mainNav.classList.contains('open')));
    mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', event => {
      if(event.key === 'Escape' && mainNav.classList.contains('open')) {
        setMenu(false);
        mobileMenu.focus();
      }
    });


    const jumpDialog = document.getElementById('quickJump');
    const jumpSearch = document.getElementById('jumpSearch');
    const jumpLinks = Array.from(document.querySelectorAll('#jumpResults a'));
    function showJump() {
      if (!jumpDialog.open) {
        jumpLinks.forEach(link => link.hidden = false);
        document.getElementById('jumpEmpty').hidden = true;
        jumpSearch.value = '';
        jumpDialog.showModal();
        jumpSearch.focus();
      }
    }
    document.getElementById('jumpOpen').addEventListener('click', () => { setMenu(false); showJump(); });
    document.getElementById('jumpClose').addEventListener('click', () => jumpDialog.close());
    jumpSearch.addEventListener('input', () => {
      const query = jumpSearch.value.trim().toLowerCase();
      jumpLinks.forEach(link => link.hidden = !link.textContent.toLowerCase().includes(query));
      document.getElementById('jumpEmpty').hidden = jumpLinks.some(link => !link.hidden);
    });
    jumpLinks.forEach(link => link.addEventListener('click', () => jumpDialog.close()));
    document.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); showJump();
      }
    });


})();
