'use strict';

const EventEmitter = require('events');
const { Events, SocketErrors } = require('./constants');
const Utils = require('./utils');

// Node >= 22 possui WebSocket global; em versoes anteriores usa o pacote "ws" vendorado.
const WebSocketImpl = typeof WebSocket !== 'undefined' ? WebSocket : require('ws');

/**
 * Cliente WebSocket do servico principal para comunicacao com o Ulanzi Studio.
 * Adaptado para CommonJS a partir do UlanziDeckPlugin-SDK oficial (protocolo V2.1.2).
 */
class UlanziApi extends EventEmitter {
  constructor() {
    super();
    this.key = '';
    this.uuid = '';
    this.actionid = '';
    this.websocket = null;
    this.language = 'en';
  }

  connect(uuid, port = 3906, address = '127.0.0.1') {
    // O host inicia o processo com: node app.js <address> <port> <language>
    const [argvAddress, argvPort, argvLanguage] = process.argv.slice(2);

    this.address = argvAddress || address;
    this.port = argvPort || port;
    this.language = Utils.adaptLanguage(argvLanguage || 'en');
    this.uuid = uuid;

    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }

    // Servico principal possui UUID de 4 segmentos; actions possuem mais.
    const isMain = this.uuid.split('.').length === 4;

    this.websocket = new WebSocketImpl(`ws://${this.address}:${this.port}`);

    this.websocket.onopen = () => {
      Utils.log(`[ULANZI] MAIN WEBSOCKET OPEN: ${this.uuid}`);
      this.websocket.send(JSON.stringify({
        code: 0,
        cmd: Events.CONNECTED,
        uuid: this.uuid
      }));
      this.emit(Events.CONNECTED, {});
    };

    this.websocket.onerror = (evt) => {
      const error = `[ULANZI] MAIN WEBSOCKET ERROR: ${evt && evt.message ? evt.message : SocketErrors.DEFAULT}`;
      Utils.warn(error);
      this.emit(Events.ERROR, error);
    };

    this.websocket.onclose = () => {
      Utils.warn(`[ULANZI] MAIN WEBSOCKET CLOSED: ${this.uuid}`);
      this.emit(Events.CLOSE);
    };

    this.websocket.onmessage = (evt) => {
      const data = evt && evt.data ? Utils.parseJson(evt.data) : null;

      // Ignora respostas de confirmacao (com "code") que nao sejam requisicoes.
      if (!data || (typeof data.code !== 'undefined' && data.cmdType !== 'REQUEST')) return;

      if (!this.key && data.uuid === this.uuid && data.key) this.key = data.key;
      if (!this.actionid && data.uuid === this.uuid && data.actionid) this.actionid = data.actionid;

      if (isMain) {
        // Servico principal confirma o recebimento para o host.
        this.send(data.cmd, { code: 0, ...data });
      }

      // "clear" traz um array de alvos; anexa o context a cada item.
      if (data.cmd === 'clear') {
        if (data.param) {
          for (let i = 0; i < data.param.length; i++) {
            data.param[i].context = this.encodeContext(data.param[i]);
          }
        }
      } else {
        data.context = this.encodeContext(data);
      }

      this.emit(data.cmd, data);
    };
  }

  encodeContext(jsn) {
    return jsn.uuid + '___' + jsn.key + '___' + jsn.actionid;
  }

  decodeContext(context) {
    const deCtx = context.split('___');
    return { uuid: deCtx[0], key: deCtx[1], actionid: deCtx[2] };
  }

  send(cmd, params) {
    if (this.websocket && this.websocket.readyState === WebSocketImpl.OPEN) {
      this.websocket.send(JSON.stringify({
        cmd,
        uuid: this.uuid,
        key: this.key,
        actionid: this.actionid,
        ...params
      }));
    }
  }

  sendParamFromPlugin(settings, context) {
    const { uuid, key, actionid } = context ? this.decodeContext(context) : {};
    this.send(Events.PARAMFROMPLUGIN, {
      uuid: uuid || this.uuid,
      key: key || this.key,
      actionid: actionid || this.actionid,
      param: settings
    });
  }

  /** Servico principal -> PropertyInspector (transparente, nao persistido). */
  sendToPropertyInspector(settings, context) {
    const { uuid, key, actionid } = context ? this.decodeContext(context) : {};
    this.send(Events.SENDTOPROPERTYINSPECTOR, {
      uuid,
      key,
      actionid,
      payload: settings
    });
  }

  toast(msg) {
    this.send(Events.TOAST, { msg });
  }

  /** Grava no log do host: %APPDATA%/Ulanzi/UlanziDeck/logs/{uuid}.log */
  logMessage(msg, level) {
    this.send(Events.LOGMESSAGE, { message: msg, level: level || 'info' });
  }

  /** Exibe um alerta breve (triangulo) sobre a tecla. */
  showAlert(context) {
    const { uuid, key, actionid } = context ? this.decodeContext(context) : {};
    this.send(Events.SHOWALERT, {
      uuid: uuid || this.uuid,
      key: key || this.key,
      actionid: actionid || this.actionid
    });
  }

  openUrl(url, local, param) {
    this.send(Events.OPENURL, { url, local: !!local, param: param || null });
  }

  /** Define o icone da tecla por indice da lista States do manifest.json. */
  setStateIcon(context, state, text) {
    const { uuid, key, actionid } = this.decodeContext(context);
    this.send(Events.STATE, {
      param: {
        statelist: [{
          uuid,
          key,
          actionid,
          type: 0,
          state,
          textData: text || '',
          showtext: !!text
        }]
      }
    });
  }

  /** Define o icone da tecla com imagem base64. */
  setBaseDataIcon(context, data, text) {
    const { uuid, key, actionid } = this.decodeContext(context);
    this.send(Events.STATE, {
      param: {
        statelist: [{
          uuid,
          key,
          actionid,
          type: 1,
          data,
          textData: text || '',
          showtext: !!text
        }]
      }
    });
  }

  // ---- Registro de listeners ----
  onConnected(fn) { this.on(Events.CONNECTED, fn); return this; }
  onClose(fn) { this.on(Events.CLOSE, fn); return this; }
  onError(fn) { this.on(Events.ERROR, fn); return this; }
  onAdd(fn) { this.on(Events.ADD, fn); return this; }
  onRun(fn) { this.on(Events.RUN, fn); return this; }
  onKeyDown(fn) { this.on(Events.KEYDOWN, fn); return this; }
  onKeyUp(fn) { this.on(Events.KEYUP, fn); return this; }
  onSetActive(fn) { this.on(Events.SETACTIVE, fn); return this; }
  onClear(fn) { this.on(Events.CLEAR, fn); return this; }
  onParamFromApp(fn) { this.on(Events.PARAMFROMAPP, fn); return this; }
  onParamFromPlugin(fn) { this.on(Events.PARAMFROMPLUGIN, fn); return this; }
  onSendToPlugin(fn) { this.on(Events.SENDTOPLUGIN, fn); return this; }
  onDidReceiveSettings(fn) { this.on(Events.DIDRECEIVESETTINGS, fn); return this; }
  onDidReceiveGlobalSettings(fn) { this.on(Events.DIDRECEIVEGLOBALSETTINGS, fn); return this; }
}

module.exports = UlanziApi;
