'use strict';

/**
 * Teste de integracao do SoundPadClient contra um SoundPad em execucao.
 * Uso: node test-soundpad.js [--play]
 * --play: toca o primeiro som da lista por ~600ms e para (teste audivel).
 */

const { SoundPadClient } = require('../com.ulanzi.soundpad.ulanziPlugin/plugin/soundpad/soundpadClient');

const doPlay = process.argv.includes('--play');
const client = new SoundPadClient();

function fail(msg, err) {
  console.error('FALHOU:', msg, err ? (err.message || err) : '');
  process.exit(1);
}

async function main() {
  client.start();

  await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('timeout ao conectar no pipe')), 5000);
    client.once('connected', () => { clearTimeout(to); resolve(); });
  }).catch(e => fail('conexao', e));

  console.log('1. Conexao ao pipe: OK');

  const alive = await client.isAlive();
  console.log(`2. IsAlive(): ${alive ? 'OK' : 'FALHOU'}`);
  if (!alive) process.exit(1);

  const version = await client.getVersion().catch(e => fail('GetVersion', e));
  console.log(`3. GetVersion(): ${version}`);

  const status = await client.getPlayStatus().catch(e => fail('GetPlayStatus', e));
  console.log(`4. GetPlayStatus(): ${status}`);

  const sounds = await client.getSoundList().catch(e => fail('GetSoundlist', e));
  console.log(`5. GetSoundlist(): ${sounds.length} sons`);
  sounds.slice(0, 5).forEach(s => console.log(`   #${s.index}  ${s.title}`));

  if (doPlay && sounds.length > 0) {
    const first = sounds[0].index;
    await client.playSound(first, 'speakers').catch(e => fail('DoPlaySound', e));
    console.log(`6. DoPlaySound(${first}, speakers): OK`);
    await new Promise(r => setTimeout(r, 600));
    await client.stopSound().catch(e => fail('DoStopSound', e));
    console.log('7. DoStopSound(): OK');
  } else if (doPlay) {
    console.log('6. (pulado: lista de sons vazia)');
  }

  client.stop();
  console.log('TODOS OS TESTES PASSARAM');
  process.exit(0);
}

main().catch(e => fail('inesperado', e));
