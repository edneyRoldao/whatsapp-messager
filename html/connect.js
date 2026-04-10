(function () {
  "use strict";

  function shouldRetryForQr(data) {
    return (
      data.message === "QR not generated yet" ||
      data.message === "Already initializing" ||
      data.message === "Initializing connection"
    );
  }
  var RETRY_DELAY_MS = 1500;
  var MAX_QR_WAIT_ATTEMPTS = 60;
  var READY_POLL_DELAY_MS = 2000;
  var MAX_READY_POLL_ATTEMPTS = 120;

  var apiBaseInput = document.getElementById("apiBase");
  var btnConnect = document.getElementById("btnConnect");
  var btnStop = document.getElementById("btnStop");
  var statusEl = document.getElementById("status");
  var qrWrap = document.getElementById("qrWrap");
  var qrImage = document.getElementById("qrImage");

  var aborted = false;
  var readyPollTimer = null;

  function setStatus(text, kind) {
    statusEl.textContent = text || "";
    statusEl.classList.remove("error", "ok");
    if (kind === "error") statusEl.classList.add("error");
    if (kind === "ok") statusEl.classList.add("ok");
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function getApiBase() {
    var v = (apiBaseInput && apiBaseInput.value) || "";
    return v.replace(/\/$/, "");
  }

  function postConnect() {
    var base = getApiBase();
    return fetch(base + "/whatsapp/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).then(function (res) {
      if (!res.ok) {
        throw new Error("HTTP " + res.status);
      }
      return res.json();
    });
  }

  function showQr(dataUrl) {
    qrWrap.classList.remove("hidden");
    qrImage.src = dataUrl;
  }

  function hideQr() {
    qrWrap.classList.add("hidden");
    qrImage.removeAttribute("src");
  }

  function stopReadyPoll() {
    if (readyPollTimer !== null) {
      clearTimeout(readyPollTimer);
      readyPollTimer = null;
    }
  }

  function scheduleReadyPoll(attempt) {
    if (aborted) return;
    if (attempt >= MAX_READY_POLL_ATTEMPTS) {
      setStatus("Timed out waiting for connection after scanning QR.", "error");
      btnConnect.disabled = false;
      btnStop.disabled = true;
      return;
    }

    readyPollTimer = setTimeout(function () {
      postConnect()
        .then(function (data) {
          if (aborted) return;
          if (data.ready) {
            stopReadyPoll();
            hideQr();
            setStatus(data.message || "Connected.", "ok");
            btnConnect.disabled = false;
            btnStop.disabled = true;
            return;
          }
          if (data.qr) {
            showQr(data.qr);
          }
          scheduleReadyPoll(attempt + 1);
        })
        .catch(function (err) {
          if (aborted) return;
          stopReadyPoll();
          setStatus(String(err.message || err), "error");
          btnConnect.disabled = false;
          btnStop.disabled = true;
        });
    }, READY_POLL_DELAY_MS);
  }

  function waitForQrWithRetry() {
    var attempt = 0;

    function step() {
      if (aborted) {
        btnConnect.disabled = false;
        btnStop.disabled = true;
        return Promise.resolve();
      }

      return postConnect()
        .then(function (data) {
          if (aborted) return;

          if (data.ready) {
            hideQr();
            setStatus(data.message || "Connected.", "ok");
            btnConnect.disabled = false;
            btnStop.disabled = true;
            return;
          }

          if (data.qr) {
            showQr(data.qr);
            setStatus("Scan the QR code with your phone.", "ok");
            scheduleReadyPoll(0);
            return;
          }

          if (shouldRetryForQr(data)) {
            attempt += 1;
            if (attempt > MAX_QR_WAIT_ATTEMPTS) {
              setStatus("Timed out waiting for QR from server.", "error");
              btnConnect.disabled = false;
              btnStop.disabled = true;
              return;
            }
            setStatus(
              "Waiting for QR… (" + attempt + "/" + MAX_QR_WAIT_ATTEMPTS + ")"
            );
            return delay(RETRY_DELAY_MS).then(function () {
              if (aborted) {
                btnConnect.disabled = false;
                btnStop.disabled = true;
                return;
              }
              return step();
            });
          }

          setStatus("Unexpected response: " + JSON.stringify(data), "error");
          btnConnect.disabled = false;
          btnStop.disabled = true;
        })
        .catch(function (err) {
          if (aborted) return;
          setStatus(String(err.message || err), "error");
          btnConnect.disabled = false;
          btnStop.disabled = true;
        });
    }

    return step();
  }

  btnConnect.addEventListener("click", function () {
    aborted = false;
    stopReadyPoll();
    hideQr();
    btnConnect.disabled = true;
    btnStop.disabled = false;
    setStatus("Connecting…");
    waitForQrWithRetry();
  });

  btnStop.addEventListener("click", function () {
    aborted = true;
    stopReadyPoll();
    btnConnect.disabled = false;
    btnStop.disabled = true;
    setStatus("Stopped.");
  });
})();
