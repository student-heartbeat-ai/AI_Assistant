// Loads Zoom's Meeting SDK and joins with the ticket our server issued. The
// ticket arrives through sessionStorage, so it is never in an address.
(function () {
  var VERSION = "6.10.5"; // Zoom stops old versions: check for a newer one a few times a year.
  var status = document.getElementById("status");
  var saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem("meeting"));
    sessionStorage.removeItem("meeting");
  } catch {}

  // Reloading this page has no ticket: go back the way the visitor came.
  if (!saved || !saved.ticket) {
    if (history.length > 1) history.back();
    else location.replace("/");
    return;
  }

  var safe = /^\/(?![\/\\])/.test(saved.returnPath) ? saved.returnPath : "/";
  var returnUrl = location.origin + safe;
  var labels = saved.labels;
  document.documentElement.lang = saved.lang || "en";
  document.documentElement.dir = saved.dir || "ltr";
  status.textContent = labels.loading;

  function fail(detail) {
    console.error("[Meeting]", detail);
    status.style.display = "";
    status.textContent = labels.failed;
    var link = document.createElement("a");
    link.href = returnUrl;
    link.textContent = labels.back;
    status.appendChild(document.createElement("br"));
    status.appendChild(link);
  }

  var base = "https://source.zoom.us/" + VERSION + "/lib/vendor/";
  var scripts = [
    base + "react.min.js",
    base + "react-dom.min.js",
    base + "redux.min.js",
    base + "redux-thunk.min.js",
    base + "lodash.min.js",
    "https://source.zoom.us/zoom-meeting-" + VERSION + ".min.js",
  ];

  (function load(i) {
    if (i === scripts.length) return join();
    var script = document.createElement("script");
    script.src = scripts[i];
    script.onload = function () { load(i + 1); };
    script.onerror = function () { fail("Could not load " + scripts[i]); };
    document.body.appendChild(script);
  })(0);

  function join() {
    var zoom = window.ZoomMtg;
    var ticket = saved.ticket;
    zoom.preLoadWasm();
    zoom.prepareWebSDK();
    zoom.init({
      leaveUrl: returnUrl,
      patchJsMedia: true,
      // Keep Zoom's own link, number and passcode off the screen.
      disableInvite: true,
      meetingInfo: ["topic", "host", "participant"],
      success: function () {
        status.style.display = "none";
        zoom.join({
          signature: ticket.signature,
          meetingNumber: ticket.meetingNumber,
          passWord: ticket.passWord,
          userName: ticket.userName,
          zak: ticket.zak,
          error: fail,
        });
      },
      error: fail,
    });
  }
})();
