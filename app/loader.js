/* Starts the app. On a local copy the questions are in data.js. On the hosted copy they are stored
   scrambled (data.enc) and are unlocked here with the passcode, which is remembered on this device. */
(function () {
  "use strict";
  var app = document.getElementById("app"), KEY = "ptc.pass";
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
  if (window.PTC_DATA) { window.PTC_START(); return; }

  function b64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function unlock(pass, env) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]).then(function (k) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(env.salt), iterations: env.iter, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    }).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(env.iv) }, key, b64(env.data));
    }).then(function (gz) {
      return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }).then(function (json) { window.PTC_DATA = JSON.parse(json); });
  }
  function gate(env, msg) {
    app.innerHTML = '<form class="gate card"><h2 style="color:var(--green)">Pass the CORE</h2><p class="small" style="margin-top:8px">Enter the passcode you were given.</p>' +
      '<input type="password" id="pc" autocomplete="off" aria-label="Passcode" autofocus><p class="err" role="alert">' + (msg || "") + '</p><button class="primary" type="submit">Open</button></form>';
    app.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var p = document.getElementById("pc").value.trim();
      if (p) go(env, p);
    });
  }
  function go(env, pass) {
    app.innerHTML = '<p class="loading">Opening…</p>';
    unlock(pass, env).then(function () {
      try { localStorage.setItem(KEY, pass); } catch (e) { /* fine */ }
      window.PTC_START();
    }).catch(function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* fine */ }
      gate(env, "That passcode did not work. Check it and try again.");
    });
  }
  if (!window.crypto || !crypto.subtle || !window.DecompressionStream) {
    app.innerHTML = '<p class="loading">This browser is too old to open the app. Please use a current version of Edge, Chrome or Firefox.</p>'; return;
  }
  fetch("data.enc").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (env) {
    var saved = null; try { saved = localStorage.getItem(KEY); } catch (e) { /* fine */ }
    if (saved) go(env, saved); else gate(env);
  }).catch(function () { app.innerHTML = '<p class="loading">Could not load the questions. Check your connection and reload the page.</p>'; });
})();
