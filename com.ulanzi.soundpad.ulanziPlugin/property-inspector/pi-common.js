'use strict';

/**
 * Logica compartilhada dos Property Inspectors do SoundPad Controller.
 * Requer: libs do SDK carregadas antes ($UD global) e um form #property-inspector.
 */
/* global $UD, Utils */

var PI = (function () {
  var ACTION_SETTING = {};
  var form = null;
  var statusDot = null;
  var statusText = null;
  var versionText = null;
  var soundSelect = null;   // presente apenas no PI de Play Sound
  var soundIndexInput = null;
  var lastSounds = [];

  function tt(key) {
    return ($UD && typeof $UD.t === 'function' && $UD.t(key)) || key;
  }

  function sendSettings() {
    ACTION_SETTING = Utils.getFormValue(form);
    $UD.sendParamFromPlugin(ACTION_SETTING);
  }

  function restoreSettings(params) {
    ACTION_SETTING = params || {};
    Utils.setFormValue(ACTION_SETTING, form);
    syncSelectFromInput();
  }

  function syncSelectFromInput() {
    if (!soundSelect || !soundIndexInput) return;
    var v = String(soundIndexInput.value || '');
    if (v && soundSelect.querySelector('option[value="' + v + '"]')) {
      soundSelect.value = v;
    } else {
      soundSelect.value = '';
    }
  }

  function renderStatus(connected, version) {
    if (!statusDot) return;
    statusDot.style.background = connected ? '#2ecc71' : '#e74c3c';
    statusText.textContent = connected ? tt('Connected') : tt('SoundPad not running');
    if (versionText) {
      versionText.textContent = connected && version ? ('SoundPad ' + version) : '';
    }
  }

  function renderSoundList(sounds) {
    if (!soundSelect) return;
    lastSounds = sounds || [];
    while (soundSelect.options.length > 1) soundSelect.remove(1);
    lastSounds.forEach(function (s) {
      var opt = document.createElement('option');
      opt.value = String(s.index);
      opt.textContent = s.index + '. ' + s.title;
      soundSelect.appendChild(opt);
    });
    syncSelectFromInput();
  }

  function flashTestResult(ok) {
    var btn = document.getElementById('sp-test');
    if (!btn) return;
    var original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;
    btn.textContent = ok ? tt('Sent!') : tt('Failed');
    btn.style.color = ok ? '#2ecc71' : '#e74c3c';
    setTimeout(function () {
      btn.textContent = btn.dataset.label;
      btn.style.color = '';
    }, 1500);
  }

  function init(actionUuid) {
    $UD.connect(actionUuid);

    $UD.onConnected(function () {
      form = document.querySelector('#property-inspector');
      statusDot = document.getElementById('sp-status-dot');
      statusText = document.getElementById('sp-status-text');
      versionText = document.getElementById('sp-version');
      soundSelect = document.getElementById('sp-sound-select');
      soundIndexInput = form ? form.querySelector('[name="soundIndex"]') : null;

      document.querySelector('.udpi-wrapper').classList.remove('hidden');

      form.addEventListener('input', Utils.debounce(function () {
        syncSelectFromInput();
        sendSettings();
      }));

      if (soundSelect) {
        soundSelect.addEventListener('change', function () {
          if (soundSelect.value) {
            soundIndexInput.value = soundSelect.value;
            sendSettings();
          }
        });
      }

      var refreshBtn = document.getElementById('sp-refresh');
      if (refreshBtn) {
        refreshBtn.addEventListener('click', function (e) {
          e.preventDefault();
          $UD.sendToPlugin({ event: 'refresh' });
        });
      }

      var testBtn = document.getElementById('sp-test');
      if (testBtn) {
        testBtn.addEventListener('click', function (e) {
          e.preventDefault();
          $UD.sendToPlugin({ event: 'test', settings: Utils.getFormValue(form) });
        });
      }

      // Pergunta status + lista de sons ao servico principal
      $UD.sendToPlugin({ event: 'init' });
    });

    $UD.onAdd(function (jsn) {
      if (jsn && jsn.param) restoreSettings(jsn.param);
    });

    $UD.onParamFromApp(function (jsn) {
      if (jsn && jsn.param) restoreSettings(jsn.param);
    });

    $UD.onSendToPropertyInspector(function (jsn) {
      var payload = jsn && jsn.payload ? jsn.payload : {};
      if (payload.event === 'status') {
        renderStatus(payload.connected, payload.version);
        renderSoundList(payload.sounds);
      } else if (payload.event === 'testResult') {
        flashTestResult(payload.ok);
      }
    });
  }

  return { init: init };
})();
