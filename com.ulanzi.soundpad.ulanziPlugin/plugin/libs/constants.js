'use strict';

/**
 * Eventos do protocolo Ulanzi JS Plugin (V2.1.2).
 * Adaptado para CommonJS a partir do UlanziDeckPlugin-SDK oficial.
 * https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK
 */
const Events = Object.freeze({
  CONNECTED: 'connected',
  CLOSE: 'close',
  ERROR: 'error',
  ADD: 'add',
  RUN: 'run',
  PARAMFROMAPP: 'paramfromapp',
  PARAMFROMPLUGIN: 'paramfromplugin',
  SETACTIVE: 'setactive',
  CLEAR: 'clear',
  TOAST: 'toast',
  STATE: 'state',
  OPENURL: 'openurl',
  OPENVIEW: 'openview',
  SELECTDIALOG: 'selectdialog',
  LOGMESSAGE: 'logMessage',
  HOTKEY: 'hotkey',
  SHOWALERT: 'showAlert',
  SENDTOPROPERTYINSPECTOR: 'sendToPropertyInspector',
  SENDTOPLUGIN: 'sendToPlugin',
  GETSETTINGS: 'getSettings',
  SETSETTINGS: 'setSettings',
  DIDRECEIVESETTINGS: 'didReceiveSettings',
  SETGLOBALSETTINGS: 'setGlobalSettings',
  GETGLOBALSETTINGS: 'getGlobalSettings',
  DIDRECEIVEGLOBALSETTINGS: 'didReceiveGlobalSettings',
  KEYDOWN: 'keydown',
  KEYUP: 'keyup',
  DIALEDOWN: 'dialdown',
  DIALEUP: 'dialup',
  DIALROTATE: 'dialrotate'
});

const SocketErrors = {
  DEFAULT: 'closed *****'
};

module.exports = { Events, SocketErrors };
