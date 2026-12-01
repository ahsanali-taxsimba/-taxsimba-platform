(function () {
  "use strict";

  var qs = new URLSearchParams(window.location.search);
  var API = (qs.get("api") || window.location.origin).replace(/\/$/, "");
  var SITE = (qs.get("site") || "https://www.taxsimba.co.uk").replace(/\/$/, "");

  var SESSION_KEY = "simba_embed_session_v1";
  var OWNER_KEY = "simba_embed_owner_v1";
  var HISTORY_KEY = "simba_embed_history_v1";
  var LEAD_EMAIL_KEY = "simba_lead_email_v1";

  var shell = document.querySelector(".sp-shell");
  var messagesEl = document.getElementById("sp-messages");
  var intro = document.getElementById("sp-intro");
  var bodyEl = document.getElementById("sp-body");
  var form = document.getElementById("sp-form");
  var emailInput = document.getElementById("sp-email");
  var input = document.getElementById("sp-input");
  var sendBtn = document.getElementById("sp-send");
  var live = document.getElementById("sp-live");
  var closeBtn = document.getElementById("sp-close");
  var newBtn = document.getElementById("sp-new");
  var deleteBtn = document.getElementById("sp-delete");

  var busy = false;
  var history = loadHistory();
  var userPinnedScroll = false;
  var lastScrollTop = 0;

  function sessionId() {
    try {
      var sid = sessionStorage.getItem(SESSION_KEY);
      if (sid) return sid;
      sid =
        "simba_" +
        Math.random().toString(36).slice(2) +
        Date.now().toString(36);
      sessionStorage.setItem(SESSION_KEY, sid);
      return sid;
    } catch (_) {
      return "simba_ephemeral_" + Date.now();
    }
  }

  function ownerToken() {
    try {
      return sessionStorage.getItem(OWNER_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function saveOwnerToken(token) {
    if (!token) return;
    try {
      sessionStorage.setItem(OWNER_KEY, String(token));
    } catch (_) {}
  }

  function clearOwnerToken() {
    try {
      sessionStorage.removeItem(OWNER_KEY);
    } catch (_) {}
  }

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-40) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-40)));
    } catch (_) {}
  }

  function setLive(msg) {
    if (live) live.textContent = msg || "";
  }

  function updateSend() {
    if (!sendBtn) return;
    var has = input && input.value && input.value.trim().length > 0;
    sendBtn.disabled = busy || !has;
    sendBtn.title = busy
      ? "SIMBA is responding…"
      : has
        ? "Send question"
        : "Please type your question";
  }

  function setConversationActive(on) {
    if (shell) shell.classList.toggle("conversation-active", !!on);
    if (intro) intro.hidden = !!on;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** Light formatting: bold **text**, links — never show raw markdown dumps. */
  function formatAssistant(text) {
    var safe = escapeHtml(text || "");
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(
      /(https:\/\/(?:www\.)?(?:gov\.uk|taxsimba\.co\.uk)[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>',
    );
    return safe;
  }

  function appendBubble(role, text, opts) {
    opts = opts || {};
    var wrap = document.createElement("div");
    wrap.className = "sp-turn-anchor";
    var el = document.createElement("div");
    el.className = "sp-bubble " + role + (opts.pending ? " pending" : "");
    if (role === "assistant") el.innerHTML = formatAssistant(text);
    else el.textContent = text;
    wrap.appendChild(el);
    if (opts.packages && opts.packages.length) {
      var pack = document.createElement("div");
      pack.className = "sp-packages";
      opts.packages.forEach(function (p) {
        var card = document.createElement("div");
        card.className = "sp-pkg";
        var price = p.price_gbp != null ? "£" + p.price_gbp : "";
        var why = p.recommendation_reason || p.description || "";
        var inclusions = Array.isArray(p.inclusions)
          ? p.inclusions.slice(0, 6).join("; ")
          : "";
        var start =
          p.choose_url ||
          (p.registration_path ? SITE + p.registration_path : SITE + "/register");
        var details =
          p.family === "mtd" || /simbian/i.test(p.name || "")
            ? SITE + "/making-tax-digital"
            : SITE + "/self-assessment";
        card.innerHTML =
          "<strong>" +
          escapeHtml(p.name || p.code) +
          "</strong>" +
          '<div class="sp-pkg-meta">' +
          escapeHtml(price) +
          (p.billing ? " · " + escapeHtml(p.billing) : "") +
          (p.vat_note ? " · " + escapeHtml(p.vat_note) : "") +
          "</div>" +
          (why ? "<div>" + escapeHtml(why) + "</div>" : "") +
          (inclusions
            ? '<div class="sp-pkg-meta">Includes: ' +
              escapeHtml(inclusions) +
              "</div>"
            : "") +
          '<div class="sp-pkg-actions">' +
          '<a class="primary" href="' +
          escapeHtml(start) +
          '" target="_blank" rel="noopener noreferrer">Get started</a>' +
          '<a class="secondary" href="' +
          escapeHtml(details) +
          '" target="_blank" rel="noopener noreferrer">Package details</a>' +
          "</div>";
        pack.appendChild(card);
      });
      wrap.appendChild(pack);
    }
    messagesEl.appendChild(wrap);
    return wrap;
  }

  function renderHistory() {
    messagesEl.innerHTML = "";
    history.forEach(function (m) {
      if (m.role === "user" || m.role === "assistant") {
        appendBubble(m.role, m.content || "");
      }
    });
    setConversationActive(history.length > 0);
  }

  /**
   * Place the latest user question near the top of the visible conversation
   * area. Do not force-scroll to the end of a long answer.
   */
  function positionQuestionNearTop(anchorEl) {
    if (!bodyEl || !anchorEl || userPinnedScroll) return;
    // Keep the full question below the fixed header / safe area — never tuck
    // the first line under chrome. Use a generous top inset inside the body.
    var bodyRect = bodyEl.getBoundingClientRect();
    var anchorRect = anchorEl.getBoundingClientRect();
    var topInset = 20;
    var delta = anchorRect.top - bodyRect.top - topInset;
    bodyEl.scrollTop = Math.max(0, bodyEl.scrollTop + delta);
    lastScrollTop = bodyEl.scrollTop;
  }

  if (bodyEl) {
    bodyEl.addEventListener(
      "scroll",
      function () {
        var st = bodyEl.scrollTop;
        if (Math.abs(st - lastScrollTop) > 8) {
          // User moved away from programmatic position → preserve reading.
          userPinnedScroll = true;
        }
        lastScrollTop = st;
        // Near bottom again — allow future question positioning.
        if (
          bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight <
          48
        ) {
          userPinnedScroll = false;
        }
      },
      { passive: true },
    );
  }

  async function sendMessage(text) {
    var userText = String(text || "").trim();
    if (!userText || busy) return;
    busy = true;
    updateSend();
    setConversationActive(true);
    userPinnedScroll = false;

    var anchor = appendBubble("user", userText);
    positionQuestionNearTop(anchor);
    history.push({ role: "user", content: userText });
    saveHistory();
    if (input) {
      input.value = "";
      input.style.height = "auto";
    }
    updateSend();

    var pending = appendBubble("assistant", "SIMBA is preparing an answer…", {
      pending: true,
    });
    setLive("SIMBA is preparing an answer");

    try {
      var payload = {
        session_id: sessionId(),
        message: userText,
        history: history.slice(0, -1).slice(-20),
      };
      var email = (emailInput && emailInput.value) || "";
      email = String(email).trim();
      if (email) {
        try {
          sessionStorage.setItem(LEAD_EMAIL_KEY, email);
        } catch (_) {}
      }

      var headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      var ot = ownerToken();
      if (ot) headers["X-Simba-Owner-Token"] = ot;
      var res = await fetch(API + "/api/v1/chat", {
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload),
      });
      var data = await res.json().catch(function () {
        return null;
      });
      if (!res.ok || !data) {
        throw new Error(
          (data && data.error && data.error.message) ||
            "SIMBA could not answer just now.",
        );
      }
      if (data.session_owner_token) saveOwnerToken(data.session_owner_token);
      pending.remove();
      var reply = data.reply || "I could not produce an answer.";
      appendBubble("assistant", reply, { packages: data.packages || [] });
      history.push({ role: "assistant", content: reply });
      saveHistory();
      // Keep the question near the top; do not jump to end of long answers.
      positionQuestionNearTop(anchor);
      setLive("Answer ready");
    } catch (err) {
      pending.remove();
      appendBubble(
        "assistant",
        "Sorry — SIMBA hit a temporary problem. Please try again, or use WhatsApp, Enquiry or Book Advice below.",
      );
      setLive("Error");
    } finally {
      busy = false;
      updateSend();
      if (input) input.focus();
    }
  }

  function clearConversation(opts) {
    opts = opts || {};
    history = [];
    saveHistory();
    try {
      if (opts.newSession) {
        sessionStorage.removeItem(SESSION_KEY);
        clearOwnerToken();
      }
    } catch (_) {}
    messagesEl.innerHTML = "";
    setConversationActive(false);
    userPinnedScroll = false;
    setLive(opts.message || "Conversation cleared");
  }

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      sendMessage(input && input.value);
    });
  }
  if (input) {
    input.addEventListener("input", function () {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 120) + "px";
      updateSend();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage(input.value);
      }
    });
  }
  document.querySelectorAll(".sp-quick-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      sendMessage(btn.getAttribute("data-q") || btn.textContent);
    });
  });
  if (closeBtn) {
    closeBtn.addEventListener("click", function () {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "simba:close" }, "*");
      }
      if (window.__SIMBA_EMBED__ && window.__SIMBA_EMBED__.close) {
        window.__SIMBA_EMBED__.close();
      }
    });
  }
  if (newBtn) {
    newBtn.addEventListener("click", function () {
      clearConversation({ newSession: true, message: "New conversation started" });
    });
  }
  if (deleteBtn) {
    deleteBtn.addEventListener("click", function () {
      if (
        history.length &&
        !window.confirm("Delete this SIMBA conversation from this device?")
      ) {
        return;
      }
      var deleteHeaders = { "Content-Type": "application/json" };
      var deleteOt = ownerToken();
      if (deleteOt) deleteHeaders["X-Simba-Owner-Token"] = deleteOt;
      var sid = sessionId();
      fetch(API + "/api/v1/sessions/delete", {
        method: "POST",
        headers: deleteHeaders,
        body: JSON.stringify({
          session_id: sid,
          session_owner_token: deleteOt || undefined,
        }),
      }).catch(function () {});
      clearConversation({ newSession: true, message: "Conversation deleted" });
    });
  }

  // Redirect legacy full-workspace deep links into this unified panel.
  if (/workspace|full-workspace/i.test(window.location.pathname)) {
    setLive("Opened unified Ask SIMBA experience");
  }

  try {
    var savedEmail = sessionStorage.getItem(LEAD_EMAIL_KEY) || "";
    if (emailInput && savedEmail) emailInput.value = savedEmail;
  } catch (_) {}

  renderHistory();
  updateSend();

  window.addEventListener("orientationchange", function () {
    setTimeout(function () {
      if (history.length) {
        var anchors = messagesEl.querySelectorAll(".sp-turn-anchor");
        var lastUser = null;
        anchors.forEach(function (a) {
          if (a.querySelector(".sp-bubble.user")) lastUser = a;
        });
        if (lastUser) positionQuestionNearTop(lastUser);
      }
    }, 250);
  });
})();
