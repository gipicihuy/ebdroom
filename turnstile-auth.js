(function () {
  "use strict";

  var SITEKEY = "0x4AAAAAAGwvV28tI6co1oan";
  var widgets = {
    login: { elId: "loginTurnstile", widgetId: null, token: "" },
    register: { elId: "registerTurnstile", widgetId: null, token: "" }
  };
  var scriptRequested = false;

  function isVisible(el) {
    return Boolean(el && el.offsetParent !== null);
  }

  function renderWidget(kind) {
    var entry = widgets[kind];
    if (!entry || !window.turnstile || entry.widgetId !== null) return;
    var el = document.getElementById(entry.elId);
    if (!el || !isVisible(el)) return;
    entry.widgetId = window.turnstile.render(el, {
      sitekey: SITEKEY,
      theme: "dark",
      callback: function (tok) {
        entry.token = tok || "";
      },
      "expired-callback": function () {
        entry.token = "";
      },
      "error-callback": function () {
        entry.token = "";
      }
    });
  }

  function renderVisible() {
    renderWidget("login");
    renderWidget("register");
  }

  function ensureScript() {
    if (window.turnstile) {
      renderVisible();
      return;
    }
    if (scriptRequested) return;
    scriptRequested = true;
    window.onEbTurnstileLoad = function () {
      renderVisible();
    };
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onEbTurnstileLoad";
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }

  function bindFormSwitchers() {
    var showReg = document.getElementById("showRegister");
    var showLog = document.getElementById("showLogin");
    if (showReg) {
      showReg.addEventListener("click", function () {
        setTimeout(function () {
          ensureScript();
          renderVisible();
        }, 0);
      });
    }
    if (showLog) {
      showLog.addEventListener("click", function () {
        setTimeout(function () {
          ensureScript();
          renderVisible();
        }, 0);
      });
    }
  }

  window.ebTurnstile = {
    getToken: function (kind) {
      var entry = widgets[kind];
      if (!entry) return "";
      if (entry.token) return entry.token;
      if (window.turnstile && entry.widgetId !== null) {
        try {
          return window.turnstile.getResponse(entry.widgetId) || "";
        } catch (e) {
          return "";
        }
      }
      return "";
    },
    reset: function (kind) {
      var entry = widgets[kind];
      if (!entry) return;
      entry.token = "";
      if (window.turnstile && entry.widgetId !== null) {
        try {
          window.turnstile.reset(entry.widgetId);
        } catch (e) {}
      }
    },
    renderVisible: renderVisible
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      bindFormSwitchers();
      ensureScript();
    });
  } else {
    bindFormSwitchers();
    ensureScript();
  }
})();
