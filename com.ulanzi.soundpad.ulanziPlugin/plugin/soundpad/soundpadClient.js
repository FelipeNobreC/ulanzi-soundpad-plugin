'use strict';

const net = require('net');
const EventEmitter = require('events');
const logger = require('../logger');

const PIPE_PATH = '\\\\.\\pipe\\sp_remote_control';
const REQUEST_TIMEOUT_MS = 2000;   // limite por comando
const QUIET_PERIOD_MS = 60;        // silencio que encerra respostas multi-chunk (XML grande)
const RECONNECT_INTERVAL_MS = 4000;

/**
 * Cliente da interface oficial de controle remoto do SoundPad (Leppsoft).
 *
 * Protocolo: comandos em texto UTF-8 escritos no named pipe
 * \\.\pipe\sp_remote_control; cada comando gera exatamente uma resposta
 * ("R-200" para sucesso, "R-xxx" para erros, ou um payload como XML/numero).
 * Referencia: https://www.leppsoft.com/soundpad/en/rc/
 *
 * Mantem conexao persistente (menor latencia) com reconexao automatica em
 * segundo plano enquanto o SoundPad estiver fechado.
 *
 * Eventos: 'connected' | 'disconnected'
 */
class SoundPadClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.connected = false;
    this.connecting = false;
    this.queue = [];          // requisicoes aguardando envio (serializadas)
    this.pending = null;      // requisicao em andamento { resolve, reject, chunks, ... }
    this.reconnectTimer = null;
    this.stopped = false;
  }

  /** Inicia o cliente e a manutencao automatica da conexao. */
  start() {
    this.stopped = false;
    this._connect();
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this._teardown(new Error('client stopped'));
  }

  isConnected() {
    return this.connected;
  }

  _connect() {
    if (this.connected || this.connecting || this.stopped) return;
    this.connecting = true;

    const socket = net.createConnection(PIPE_PATH);
    this.socket = socket;

    socket.setNoDelay && socket.setNoDelay(true);

    socket.on('connect', () => {
      this.connecting = false;
      this.connected = true;
      logger.info('[SoundPad] Conectado ao pipe de controle remoto');
      this.emit('connected');
      this._flushQueue();
    });

    socket.on('data', (chunk) => this._onData(chunk));

    socket.on('error', (err) => {
      // ENOENT = SoundPad fechado (pipe inexistente); EBUSY/EPIPE = instancia ocupada ou encerrando
      if (this.connected || (err && err.code !== 'ENOENT')) {
        logger.warn(`[SoundPad] Erro no pipe: ${err.code || err.message}`);
      }
      this._teardown(err);
    });

    socket.on('close', () => {
      this._teardown(new Error('pipe closed'));
    });
  }

  _teardown(err) {
    const wasConnected = this.connected;
    this.connected = false;
    this.connecting = false;

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }

    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (p.quietTimer) clearTimeout(p.quietTimer);
      if (p.timeoutTimer) clearTimeout(p.timeoutTimer);
      p.reject(err || new Error('disconnected'));
    }
    while (this.queue.length) {
      this.queue.shift().reject(err || new Error('disconnected'));
    }

    if (wasConnected) {
      logger.warn('[SoundPad] Conexao encerrada (SoundPad fechado?)');
      this.emit('disconnected');
    }

    if (!this.stopped && !this.reconnectTimer) {
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this._connect();
      }, RECONNECT_INTERVAL_MS);
    }
  }

  _onData(chunk) {
    const p = this.pending;
    if (!p) return; // resposta orfa (nao deveria ocorrer)

    p.chunks.push(chunk);

    const text = Buffer.concat(p.chunks).toString('utf8');

    // Respostas de status ("R-200") chegam em um unico chunk: resolve imediato.
    // Payloads (XML da lista de sons, numeros, enums) podem chegar fragmentados:
    // aguarda um curto periodo de silencio ou o fechamento do XML.
    const looksComplete =
      /^R-\d+/.test(text) ||
      (text.startsWith('<') && /<\/[A-Za-z]+>\s*$/.test(text));

    if (looksComplete) {
      this._resolvePending(text);
      return;
    }

    if (p.quietTimer) clearTimeout(p.quietTimer);
    p.quietTimer = setTimeout(() => this._resolvePending(
      Buffer.concat(p.chunks).toString('utf8')
    ), QUIET_PERIOD_MS);
  }

  _resolvePending(text) {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    if (p.quietTimer) clearTimeout(p.quietTimer);
    if (p.timeoutTimer) clearTimeout(p.timeoutTimer);
    p.resolve(text);
    this._flushQueue();
  }

  _flushQueue() {
    if (!this.connected || this.pending || this.queue.length === 0) return;
    const next = this.queue.shift();
    this.pending = next;
    next.chunks = [];
    next.timeoutTimer = setTimeout(() => {
      logger.warn(`[SoundPad] Timeout no comando: ${next.command}`);
      // Timeout indica conexao possivelmente zumbi: derruba e deixa reconectar.
      this._teardown(new Error(`timeout: ${next.command}`));
    }, REQUEST_TIMEOUT_MS);
    try {
      this.socket.write(Buffer.from(next.command, 'utf8'));
    } catch (err) {
      this._teardown(err);
    }
  }

  /**
   * Envia um comando bruto e devolve a resposta como string.
   * Rejeita se o SoundPad estiver inacessivel ou estourar o timeout.
   */
  request(command) {
    return new Promise((resolve, reject) => {
      if (this.stopped) return reject(new Error('client stopped'));
      this.queue.push({ command, resolve, reject, chunks: [] });
      if (!this.connected) {
        // Tentativa imediata: cobre o caso do SoundPad ter acabado de abrir.
        this._connect();
        // Se nem conectar, as requisicoes na fila sao rejeitadas em _teardown.
      } else {
        this._flushQueue();
      }
    });
  }

  /** Executa um comando de acao e valida a resposta "R-200". */
  async _do(command) {
    const resp = await this.request(command);
    if (!/^R-200/.test(resp)) {
      throw new Error(`SoundPad respondeu "${resp.trim()}" para ${command}`);
    }
    return true;
  }

  // ---------- Comandos de reproducao ----------

  /**
   * Toca o som pelo indice da categoria "All sounds".
   * @param {number} index indice do som (coluna # do SoundPad, comeca em 1)
   * @param {'default'|'both'|'speakers'|'mic'} output roteamento de audio
   */
  playSound(index, output) {
    switch (output) {
      case 'both': return this._do(`DoPlaySound(${index}, true, true)`);
      case 'speakers': return this._do(`DoPlaySound(${index}, true, false)`);
      case 'mic': return this._do(`DoPlaySound(${index}, false, true)`);
      default: return this._do(`DoPlaySound(${index})`); // configuracao atual do SoundPad
    }
  }

  playRandomSound(output) {
    switch (output) {
      case 'both': return this._do('DoPlayRandomSound(true, true)');
      case 'speakers': return this._do('DoPlayRandomSound(true, false)');
      case 'mic': return this._do('DoPlayRandomSound(false, true)');
      default: return this._do('DoPlayRandomSound()');
    }
  }

  stopSound() { return this._do('DoStopSound()'); }
  togglePause() { return this._do('DoTogglePause()'); }
  playNextSound() { return this._do('DoPlayNextSound()'); }
  playPreviousSound() { return this._do('DoPlayPreviousSound()'); }

  // ---------- Consultas ----------

  /** @returns {Promise<'STOPPED'|'PLAYING'|'PAUSED'|'SEEKING'>} */
  async getPlayStatus() {
    const resp = await this.request('GetPlayStatus()');
    return resp.trim();
  }

  async isAlive() {
    try {
      const resp = await this.request('IsAlive()');
      return /^R-200/.test(resp);
    } catch (e) {
      return false;
    }
  }

  async getVersion() {
    const resp = await this.request('GetVersion()');
    return resp.trim();
  }

  /**
   * Lista de sons da categoria "All sounds".
   * @returns {Promise<Array<{index: number, title: string}>>}
   */
  async getSoundList() {
    const xml = await this.request('GetSoundlist()');
    if (/^R-\d+/.test(xml)) {
      throw new Error(`SoundPad respondeu "${xml.trim()}" para GetSoundlist()`);
    }
    return parseSoundListXml(xml);
  }
}

/** Extrai {index, title} de cada <Sound .../> do XML retornado pelo SoundPad. */
function parseSoundListXml(xml) {
  const sounds = [];
  const soundRe = /<Sound\b([^>]*)\/?>/g;
  let m;
  while ((m = soundRe.exec(xml)) !== null) {
    const attrs = m[1];
    const index = matchAttr(attrs, 'index');
    const title = matchAttr(attrs, 'title');
    const url = matchAttr(attrs, 'url');
    if (index === null) continue;
    sounds.push({
      index: parseInt(index, 10),
      title: decodeXmlEntities(title || fileNameFromUrl(url) || `Som ${index}`)
    });
  }
  sounds.sort((a, b) => a.index - b.index);
  return sounds;
}

function matchAttr(attrs, name) {
  const re = new RegExp(`\\b${name}="([^"]*)"`);
  const m = re.exec(attrs);
  return m ? m[1] : null;
}

function fileNameFromUrl(url) {
  if (!url) return null;
  const clean = decodeXmlEntities(url).replace(/\\/g, '/');
  const base = clean.substring(clean.lastIndexOf('/') + 1);
  return base.replace(/\.[^.]+$/, '') || null;
}

function decodeXmlEntities(s) {
  if (!s) return s;
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

module.exports = { SoundPadClient, parseSoundListXml, PIPE_PATH };
