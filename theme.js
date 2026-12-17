"use strict";
/* Theme picker: 4 premade designs, persisted per device. */
(function () {
  var THEMES = ["studio", "premium", "nordic", "retro"];
  function current() {
    var t = document.documentElement.getAttribute("data-theme");
    return THEMES.indexOf(t) >= 0 ? t : "studio";
  }
  function apply(name, save) {
    if (THEMES.indexOf(name) < 0) name = "studio";
    document.documentElement.setAttribute("data-theme", name);
    if (save) { try { localStorage.setItem("muldvillakTheme", name); } catch (e) {} }
    document.querySelectorAll("[data-theme-choice]").forEach(function (btn) {
      var on = btn.getAttribute("data-theme-choice") === name;
      btn.classList.toggle("selected", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
  }
  document.addEventListener("DOMContentLoaded", function () {
    apply(current(), false);
    document.querySelectorAll("[data-theme-choice]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        apply(btn.getAttribute("data-theme-choice"), true);
      });
    });
  });
  window.muldvillakSetTheme = function (name) { apply(name, true); };
})();
