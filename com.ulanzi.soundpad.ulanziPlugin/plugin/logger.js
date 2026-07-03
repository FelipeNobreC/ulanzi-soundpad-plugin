'use strict';

const fs = require('fs');
const path = require('path');
const Utils = require('./libs/utils');

const MAX_LOG_SIZE = 1024 * 1024; // 1 MB; acima disso rotaciona para plugin.log.old

/**
 * Logger em arquivo (logs/plugin.log na raiz do plugin) com espelhamento
 * no console e, quando disponivel, no log do host via $UD.logMessage.
 */
class Logger {
  constructor() {
    this.ud = null;
    this.logDir = path.join(Utils.getPluginPath(), 'logs');
    this.logFile = path.join(this.logDir, 'plugin.log');
    try {
      fs.mkdirSync(this.logDir, { recursive: true });
    } catch (e) {
      this.logFile = null; // sem permissao de escrita: segue apenas com console
    }
  }

  /** Conecta o logger ao $UD para espelhar warn/error no log do host. */
  attachUD(ud) {
    this.ud = ud;
  }

  _write(level, args) {
    const msg = args.map(a => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === 'object') { try { return JSON.stringify(a); } catch (e) { return String(a); } }
      return String(a);
    }).join(' ');

    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${msg}`;

    if (level === 'error') Utils.error(msg);
    else if (level === 'warn') Utils.warn(msg);
    else Utils.log(msg);

    if (this.logFile) {
      try {
        const st = fs.existsSync(this.logFile) ? fs.statSync(this.logFile) : null;
        if (st && st.size > MAX_LOG_SIZE) {
          fs.renameSync(this.logFile, this.logFile + '.old');
        }
        fs.appendFileSync(this.logFile, line + '\n', 'utf8');
      } catch (e) { /* nunca deixa o log derrubar o plugin */ }
    }

    if (this.ud && (level === 'warn' || level === 'error')) {
      try { this.ud.logMessage(msg, level); } catch (e) { /* ignore */ }
    }
  }

  info(...args) { this._write('info', args); }
  debug(...args) { this._write('debug', args); }
  warn(...args) { this._write('warn', args); }
  error(...args) { this._write('error', args); }
}

module.exports = new Logger();
