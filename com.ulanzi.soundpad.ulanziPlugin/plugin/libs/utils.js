'use strict';

/**
 * Utilitarios do servico principal (Node.js).
 * Adaptado para CommonJS a partir do UlanziDeckPlugin-SDK oficial.
 */
class UlanziUtils {
  parseJson(jsonString) {
    if (typeof jsonString === 'object') return jsonString;
    try {
      const o = JSON.parse(jsonString);
      if (o && typeof o === 'object') return o;
    } catch (e) { /* ignore */ }
    return false;
  }

  adaptLanguage(ln) {
    let userLanguage = ln || 'en';
    if (userLanguage.indexOf('zh') === 0) {
      userLanguage = userLanguage.indexOf('CN') > -1 ? 'zh_CN' : 'zh_HK';
    } else if (userLanguage.indexOf('en') === 0) {
      userLanguage = 'en';
    } else if (userLanguage.indexOf('-') !== -1) {
      userLanguage = userLanguage.replace(/-/g, '_');
    }
    return userLanguage;
  }

  /**
   * Raiz do plugin (pasta terminada em "ulanziPlugin"), derivada do caminho
   * do script em execucao. Compativel com Windows e macOS.
   */
  getPluginPath() {
    const currentFilePath = process.argv[1] || __dirname;
    const splitTag = currentFilePath.indexOf('\\') > -1 ? '\\' : '/';
    const pathArr = currentFilePath.split(splitTag);
    const idx = pathArr.findIndex(f => f.endsWith('ulanziPlugin'));
    if (idx === -1) return currentFilePath;
    return pathArr.slice(0, idx + 1).join('/');
  }

  getSystemType() {
    return process.platform === 'win32' ? 'windows' : 'mac';
  }

  log(...msg) {
    console.log(`[${new Date().toLocaleString('en-GB', { hour12: false })}]`, ...msg);
  }

  warn(...msg) {
    console.warn(`[${new Date().toLocaleString('en-GB', { hour12: false })}]`, ...msg);
  }

  error(...msg) {
    console.error(`[${new Date().toLocaleString('en-GB', { hour12: false })}]`, ...msg);
  }
}

module.exports = new UlanziUtils();
