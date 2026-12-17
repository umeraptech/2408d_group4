/* Dashboard JS for LuxuryStay Hospitality */
(function () {
  'use strict';

  // Sidebar toggle (mobile)
  function toggleSidebar() {
    var sb = document.querySelector('.ls-sidebar');
    var ov = document.querySelector('.ls-sidebar-overlay');
    if (!sb) return;
    sb.classList.toggle('open');
    if (ov) ov.classList.toggle('show');
  }
  document.addEventListener('DOMContentLoaded', function () {
    var burger = document.querySelector('.ls-burger');
    var overlay = document.querySelector('.ls-sidebar-overlay');
    if (burger) burger.addEventListener('click', toggleSidebar);
    if (overlay) overlay.addEventListener('click', toggleSidebar);

    // Highlight active sidebar link based on current file
    var path = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.ls-sidebar .ls-nav a').forEach(function (a) {
      var href = a.getAttribute('href');
      if (href === path || (path === '' && href === 'index.html')) {
        a.classList.add('active');
      }
    });

    // Role tab switcher (login page)
    document.querySelectorAll('.role-tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.parentElement.querySelectorAll('button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
      });
    });

    // Qty buttons (reuse from template)
    document.querySelectorAll('.qty-buttons').forEach(function (wrap) {
      var input = wrap.querySelector('.qty');
      var plus = wrap.querySelector('.qtyplus');
      var minus = wrap.querySelector('.qtyminus');
      if (plus) plus.addEventListener('click', function () {
        input.value = (parseInt(input.value || '0', 10) || 0) + 1;
      });
      if (minus) minus.addEventListener('click', function () {
        var v = (parseInt(input.value || '0', 10) || 0);
        if (v > 0) input.value = v - 1;
      });
    });
  });
})();
