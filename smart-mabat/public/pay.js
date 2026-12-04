// מניעת שליחה כפולה בעמוד התשלום (שמירת הכפתור שנלחץ)
(function () {
  var f = document.getElementById('payform'); var sent = false;
  f.addEventListener('submit', function (e) {
    if (sent) { e.preventDefault(); return; }
    sent = true;
    var b = e.submitter; if (b) { var h = document.createElement('input'); h.type = 'hidden'; h.name = b.name; h.value = b.value; f.appendChild(h); }
    setTimeout(function () { f.querySelectorAll('button').forEach(function (x) { x.disabled = true; }); }, 0);
  });
})();
