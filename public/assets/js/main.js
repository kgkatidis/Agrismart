(function () {
  'use strict';

  // Mobile nav toggle
  var navToggle = document.getElementById('navToggle');
  var mainNav = document.getElementById('mainNav');
  if (navToggle && mainNav) {
    navToggle.addEventListener('click', function () {
      var isOpen = mainNav.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  // Category filter on /proionta/
  var filterBar = document.querySelector('.filter-bar');
  var grid = document.getElementById('productGrid');
  if (filterBar && grid) {
    var chips = filterBar.querySelectorAll('.filter-chip');
    var cards = grid.querySelectorAll('.product-card');
    filterBar.addEventListener('click', function (e) {
      var chip = e.target.closest('.filter-chip');
      if (!chip) return;
      chips.forEach(function (c) { c.classList.remove('active'); });
      chip.classList.add('active');
      var filter = chip.getAttribute('data-filter');
      cards.forEach(function (card) {
        var match = filter === 'all' || card.getAttribute('data-category') === filter;
        card.style.display = match ? '' : 'none';
      });
    });
  }

  // Pre-fill "Προϊόν" field on contact page from ?proion= query param
  var productField = document.getElementById('fProduct');
  if (productField) {
    var params = new URLSearchParams(window.location.search);
    var product = params.get('proion');
    if (product) productField.value = product;
  }

  // Quote form -> mailto (no backend needed on GitHub Pages)
  var quoteForm = document.getElementById('quoteForm');
  if (quoteForm) {
    quoteForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = quoteForm.name.value.trim();
      var phone = quoteForm.phone.value.trim();
      var email = quoteForm.email.value.trim();
      var product = quoteForm.product.value.trim();
      var message = quoteForm.message.value.trim();

      var to = document.body.dataset.contactEmail || '';
      var subject = 'Αίτημα προσφοράς' + (product ? ' - ' + product : '');
      var bodyLines = [
        'Ονοματεπώνυμο: ' + name,
        'Τηλέφωνο: ' + phone,
        email ? 'Email: ' + email : null,
        product ? 'Προϊόν/Υπηρεσία: ' + product : null,
        '',
        message,
      ].filter(function (l) { return l !== null; });

      var mailto = 'mailto:' + encodeURIComponent(to) +
        '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(bodyLines.join('\n'));
      window.location.href = mailto;
    });
  }
})();
