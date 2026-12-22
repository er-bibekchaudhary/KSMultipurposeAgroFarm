(function () {
  var root = document.documentElement;
  try { if (localStorage.getItem('lang') === 'en') root.lang = 'en'; } catch (e) {}
  window.L = function (ne, en) { return root.lang === 'en' ? en : ne; };
  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.querySelector('.lang-btn');
    var title = document.querySelector('title');
    var neTitle = title.textContent;
    var fields = document.querySelectorAll('[placeholder][data-en]');
    fields.forEach(function (f) { f.dataset.ne = f.placeholder; });
    function apply() {
      btn.textContent = L('English', 'नेपाली');
      title.textContent = L(neTitle, title.dataset.en);
      fields.forEach(function (f) { f.placeholder = L(f.dataset.ne, f.dataset.en); });
    }
    btn.addEventListener('click', function () {
      root.lang = L('en', 'ne');
      try { localStorage.setItem('lang', root.lang); } catch (e) {}
      apply();
    });
    apply();
  });
})();
