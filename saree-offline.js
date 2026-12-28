/* تنزيل خارطة بغداد في الخلفية مرة كل أسبوع، لتظهر فوراً حتى مع إنترنت ضعيف */
(function () {
  var KEY = "saree_map_ready", BOX = [33.20, 44.24, 33.46, 44.52];
  function x(lng, z) { return Math.floor((lng + 180) / 360 * Math.pow(2, z)); }
  function y(lat, z) { var r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z)); }
  function start() {
    var c = navigator.connection || {};
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller || !navigator.onLine) return;
    if (c.saveData || /2g/.test(c.effectiveType || "")) return;
    if (Date.now() - (+localStorage.getItem(KEY) || 0) < 7 * 864e5) return;
    fetch("https://tiles.openfreemap.org/styles/liberty").then(function (r) { return r.json(); }).then(function () {
      return fetch("https://tiles.openfreemap.org/planet").then(function (r) { return r.json(); });
    }).then(function (info) {
      var tpl = info.tiles[0], list = [], failed = 0, i = 0;
      for (var z = 10; z <= 14; z++)
        for (var a = x(BOX[1], z); a <= x(BOX[3], z); a++)
          for (var b = y(BOX[2], z); b <= y(BOX[0], z); b++) list.push(tpl.replace("{z}", z).replace("{x}", a).replace("{y}", b));
      function next() {
        if (i >= list.length) { if (failed < 10) localStorage.setItem(KEY, Date.now()); return; }
        if (failed >= 10 || document.hidden) return;
        fetch(list[i++]).then(function (r) { return r.arrayBuffer(); }).catch(function () { failed++; }).then(next);
      }
      next(); next();
    }).catch(function () {});
  }
  setTimeout(start, 8000);
})();
