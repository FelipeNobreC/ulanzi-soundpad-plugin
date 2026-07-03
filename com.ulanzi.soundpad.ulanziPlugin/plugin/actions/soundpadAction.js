'use strict';

const logger = require('../logger');

// Indices da lista "States" de cada action no manifest.json
const STATE_NORMAL = 0;
const STATE_DISCONNECTED = 1;

/**
 * Uma instancia por tecla configurada (context unico).
 * `kind` deriva do UUID da action: playSound | togglePause | stopSound |
 * nextSound | previousSound | randomSound.
 */
class SoundPadAction {
  /**
   * @param {string} context id unico da tecla (uuid___key___actionid)
   * @param {string} kind tipo da acao (ultimo segmento do UUID da action)
   * @param {object} deps { ud, client, t, notifyError }
   */
  constructor(context, kind, deps) {
    this.context = context;
    this.kind = kind;
    this.ud = deps.ud;
    this.client = deps.client;
    this.t = deps.t;
    this.notifyError = deps.notifyError;

    this.allowSend = true; // false enquanto a tecla nao esta visivel no dispositivo
    this.lastState = null;
    this.settings = {
      soundIndex: '',       // playSound: indice na categoria "All sounds"
      audioOutput: 'default', // default | both | speakers | mic
      pressBehavior: 'play'   // play | toggle (somente playSound)
    };
  }

  updateSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    logger.debug(`[Action ${this.kind}] settings atualizados: ${JSON.stringify(this.settings)}`);
  }

  /** Reflete o estado da conexao com o SoundPad no icone da tecla. */
  refreshIcon(connected) {
    const state = connected ? STATE_NORMAL : STATE_DISCONNECTED;
    if (!this.allowSend || state === this.lastState) return;
    this.lastState = state;
    this.ud.setStateIcon(this.context, state);
  }

  setActive(active) {
    this.allowSend = true;
    if (active) {
      // Forca re-render ao voltar a ficar visivel
      this.lastState = null;
      this.refreshIcon(this.client.isConnected());
    }
    this.allowSend = active;
  }

  /** Tecla pressionada: envia o comando correspondente ao SoundPad. */
  async run(overrideSettings) {
    const s = overrideSettings ? { ...this.settings, ...overrideSettings } : this.settings;

    try {
      switch (this.kind) {
        case 'playSound': {
          const index = parseInt(s.soundIndex, 10);
          if (!index || index < 1) {
            this.ud.showAlert(this.context);
            this.notifyError(this.t('No sound configured for this key'));
            return false;
          }
          if (s.pressBehavior === 'toggle') {
            const status = await this.client.getPlayStatus();
            if (status === 'PLAYING') {
              await this.client.stopSound();
              return true;
            }
          }
          await this.client.playSound(index, s.audioOutput);
          return true;
        }
        case 'randomSound':
          await this.client.playRandomSound(s.audioOutput);
          return true;
        case 'togglePause':
          await this.client.togglePause();
          return true;
        case 'stopSound':
          await this.client.stopSound();
          return true;
        case 'nextSound':
          await this.client.playNextSound();
          return true;
        case 'previousSound':
          await this.client.playPreviousSound();
          return true;
        default:
          logger.warn(`[Action] tipo desconhecido: ${this.kind}`);
          return false;
      }
    } catch (err) {
      logger.error(`[Action ${this.kind}] falha ao executar:`, err.message || err);
      this.ud.showAlert(this.context);
      this.notifyError(this.client.isConnected()
        ? this.t('Could not send command to SoundPad')
        : this.t('SoundPad is not running'));
      return false;
    }
  }

  destroy() {
    this.allowSend = false;
  }
}

module.exports = SoundPadAction;
