'use strict';

/**
 * SoundPad Controller - servico principal (Node.js)
 *
 * Ponte entre o Ulanzi Studio (WebSocket, protocolo V2.1.2) e o SoundPad
 * (named pipe oficial \\.\pipe\sp_remote_control).
 *
 * Lancado pelo host como: node app.js <address> <port> <language>
 */

const fs = require('fs');
const path = require('path');

const UlanziApi = require('./libs/ulanziApi');
const Utils = require('./libs/utils');
const logger = require('./logger');
const { SoundPadClient } = require('./soundpad/soundpadClient');
const SoundPadAction = require('./actions/soundpadAction');

const PLUGIN_UUID = 'com.ulanzi.ulanzistudio.soundpad';

const $UD = new UlanziApi();
const client = new SoundPadClient();
const ACTION_CACHES = {}; // context -> SoundPadAction

// ---------------------------------------------------------------------------
// Localizacao das mensagens emitidas pelo servico principal (toasts)
// ---------------------------------------------------------------------------
let LOCALIZATION = null;

function loadLocalization(language) {
  try {
    const file = path.join(Utils.getPluginPath(), `${language}.json`);
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    LOCALIZATION = json.Localization || null;
  } catch (e) {
    LOCALIZATION = null; // sem traducao: usa as chaves em ingles
  }
}

function t(key) {
  return (LOCALIZATION && LOCALIZATION[key]) || key;
}

// Toasts com supressao de repeticao (evita spam ao apertar varias teclas)
let lastToastMsg = '';
let lastToastAt = 0;

function notifyError(msg) {
  const now = Date.now();
  if (msg === lastToastMsg && now - lastToastAt < 4000) return;
  lastToastMsg = msg;
  lastToastAt = now;
  $UD.toast(msg);
}

// ---------------------------------------------------------------------------
// Ciclo de vida das actions
// ---------------------------------------------------------------------------
function kindFromContext(context) {
  // context = <actionUUID>___<key>___<actionid>; o tipo e o 5o segmento do UUID
  const uuid = context.split('___')[0];
  return uuid.split('.')[4] || '';
}

function getOrCreateInstance(context) {
  if (!ACTION_CACHES[context]) {
    ACTION_CACHES[context] = new SoundPadAction(context, kindFromContext(context), {
      ud: $UD,
      client,
      t,
      notifyError
    });
    logger.info(`[App] nova instancia: ${kindFromContext(context)} (${context})`);
  }
  return ACTION_CACHES[context];
}

function onSetSettings(jsn) {
  const settings = jsn.param || {};
  const instance = ACTION_CACHES[jsn.context];
  if (!instance || !settings || JSON.stringify(settings) === '{}') return;
  instance.updateSettings(settings);
}

// ---------------------------------------------------------------------------
// Eventos do Ulanzi Studio
// ---------------------------------------------------------------------------
$UD.connect(PLUGIN_UUID);
logger.attachUD($UD);
loadLocalization($UD.language);

$UD.onConnected(() => {
  logger.info(`[App] conectado ao Ulanzi Studio (lang=${$UD.language})`);
});

$UD.onAdd(jsn => {
  const instance = getOrCreateInstance(jsn.context);
  onSetSettings(jsn);
  instance.refreshIcon(client.isConnected());
});

$UD.onRun(jsn => {
  const instance = ACTION_CACHES[jsn.context];
  if (!instance) {
    // Tecla pressionada antes do evento add (ex.: reinicio do plugin)
    $UD.emit('add', jsn);
    getOrCreateInstance(jsn.context).run();
    return;
  }
  instance.run();
});

$UD.onSetActive(jsn => {
  const instance = ACTION_CACHES[jsn.context];
  if (instance) instance.setActive(jsn.active);
});

$UD.onClear(jsn => {
  if (!jsn.param) return;
  for (const item of jsn.param) {
    const instance = ACTION_CACHES[item.context];
    if (instance) {
      instance.destroy();
      delete ACTION_CACHES[item.context];
      logger.info(`[App] instancia removida: ${item.context}`);
    }
  }
});

$UD.onParamFromApp(jsn => {
  // O host tambem envia "add" com os params; garante a instancia antes
  getOrCreateInstance(jsn.context);
  onSetSettings(jsn);
});

$UD.onParamFromPlugin(jsn => onSetSettings(jsn));

$UD.onClose(() => {
  logger.warn('[App] conexao com o Ulanzi Studio encerrada; finalizando');
  client.stop();
  // O host reinicia o plugin quando necessario
  process.exit(0);
});

$UD.onError(err => {
  logger.error('[App] erro no WebSocket do Ulanzi Studio:', err);
});

// ---------------------------------------------------------------------------
// Mensagens do Property Inspector (status, lista de sons, teste)
// ---------------------------------------------------------------------------
$UD.onSendToPlugin(async jsn => {
  const payload = jsn.payload || {};
  const context = jsn.context;

  switch (payload.event) {
    case 'init':
    case 'refresh':
      await replyStatus(context);
      break;

    case 'test': {
      const instance = getOrCreateInstance(context);
      const ok = await instance.run(payload.settings || {});
      $UD.sendToPropertyInspector({ event: 'testResult', ok }, context);
      break;
    }

    default:
      logger.debug('[App] evento desconhecido do PI:', JSON.stringify(payload));
  }
});

async function replyStatus(context) {
  const status = {
    event: 'status',
    connected: client.isConnected(),
    version: null,
    sounds: []
  };

  if (client.isConnected()) {
    try {
      status.version = await client.getVersion();
      status.sounds = await client.getSoundList();
    } catch (err) {
      logger.warn('[App] falha ao consultar SoundPad para o PI:', err.message || err);
      status.connected = client.isConnected();
    }
  }

  $UD.sendToPropertyInspector(status, context);
}

// ---------------------------------------------------------------------------
// Estado da conexao com o SoundPad -> icones das teclas + aviso ao usuario
// ---------------------------------------------------------------------------
function refreshAllIcons() {
  const connected = client.isConnected();
  for (const context of Object.keys(ACTION_CACHES)) {
    ACTION_CACHES[context].refreshIcon(connected);
  }
}

client.on('connected', () => {
  logger.info('[App] SoundPad disponivel');
  refreshAllIcons();
});

client.on('disconnected', () => {
  logger.warn('[App] SoundPad indisponivel');
  refreshAllIcons();
  notifyError(t('Lost connection to SoundPad'));
});

client.start();

process.on('uncaughtException', err => {
  logger.error('[App] uncaughtException:', err);
});
process.on('unhandledRejection', reason => {
  logger.error('[App] unhandledRejection:', reason);
});
