# SoundPad Controller para Ulanzi D200

[![Available on Ulanzi Community Store](https://raw.githubusercontent.com/narlei/ulanzicommunitystore/main/docs/badges/ulanzi-community-store.svg)](https://ulanzicommunitystore.narlei.com)

> 🇬🇧 *Ulanzi Studio plugin that triggers [SoundPad](https://leppsoft.com/soundpad/) sounds from the physical keys of Ulanzi D200 / D200H / D200X stream controllers, using SoundPad's official named-pipe remote control API. Docs below are in Portuguese; the code and code comments are self-explanatory.*

Plugin para o **Ulanzi Studio** (controladoras Ulanzi D200 / D200H / D200X) que dispara sons do **SoundPad** (versão Steam ou standalone) diretamente pelos botões físicos da controladora.

```
[Botão da D200] ──▶ [Ulanzi Studio] ──▶ [Plugin (Node.js)] ──▶ [Named pipe] ──▶ [SoundPad toca o som]
```

**Testado com:** SoundPad 4.0.30 (Steam) · Ulanzi Studio (UlanziDeck) no Windows 11.

---

## Ações disponíveis

| Ação | O que faz | Configuração |
|---|---|---|
| **Tocar Som** | Toca um som específico da lista do SoundPad | Som, saída de áudio, comportamento (sempre tocar / alternar tocar-parar) |
| **Som Aleatório** | Toca um som aleatório | Saída de áudio |
| **Pausar / Retomar** | Pausa ou retoma o som atual | — |
| **Parar** | Interrompe a reprodução | — |
| **Próximo Som** | Toca o próximo som da lista | — |
| **Som Anterior** | Toca o som anterior da lista | — |

Todas as ações mostram o estado da conexão no próprio botão: quando o SoundPad está fechado, o ícone da tecla muda para o símbolo de desconectado (círculo vermelho cortado) e volta ao normal automaticamente quando o SoundPad abre.

---

## Instalação

### Opção 1 — Script (recomendado para uso local)

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -Restart
```

Copia o plugin para `%APPDATA%\Ulanzi\UlanziDeck\Plugins\` e reinicia o Ulanzi Studio.

### Opção 2 — Manual

1. Copie a pasta `com.ulanzi.soundpad.ulanziPlugin` para
   `%APPDATA%\Ulanzi\UlanziDeck\Plugins\`
2. Feche e reabra o Ulanzi Studio.

### Opção 3 — Instalador (.exe, para distribuir a terceiros)

Compile `installer/setup.iss` com o [Inno Setup](https://jrsoftware.org/isinfo.php):

```
iscc installer\setup.iss
```

Gera `installer/output/SoundPadController-Setup-1.0.0.exe`, que detecta o Ulanzi Studio aberto, oferece fechá-lo, instala e reabre.

> Não há etapa de compilação de código: o plugin roda direto do fonte (CommonJS), sem webpack/npm install. A única dependência (`ws`) já vem vendorada em `node_modules/`.

---

## Guia de configuração

1. Abra o Ulanzi Studio com a D200 conectada.
2. Na lista de ações à direita, procure a categoria **SoundPad**.
3. Arraste **Tocar Som** (ou outra ação) para um botão.
4. No painel de configuração da tecla:
   - **Status** mostra se o plugin está conectado ao SoundPad (verde = conectado). O botão **Atualizar** reconsulta o status e a lista de sons.
   - **Lista de sons**: escolha o som direto pela lista (carregada do SoundPad em tempo real). O campo **Número do som** é preenchido automaticamente — ou digite o número manualmente (coluna `#` do SoundPad, categoria "All sounds").
   - **Saída de áudio**: *Padrão do SoundPad* (usa a configuração do próprio SoundPad), *Alto-falantes + microfone*, *Somente alto-falantes* ou *Somente microfone*.
   - **Ao pressionar**: *Sempre tocar* (repete/reinicia o som a cada aperto) ou *Tocar / parar (alternar)* (aperta de novo para parar).
   - **Testar** envia o comando na hora, sem precisar apertar o botão físico.
5. Aperte o botão físico. O SoundPad toca o som imediatamente.

> Para usar com o Discord: configure o SoundPad para reproduzir no microfone (padrão dele) e selecione o microfone do SoundPad no Discord — isso é configuração do SoundPad/Discord, fora do escopo do plugin.

---

## Como funciona (decisões técnicas)

### Comunicação com o SoundPad: named pipe oficial

O SoundPad expõe uma [interface oficial de controle remoto](https://www.leppsoft.com/soundpad/en/rc/) via named pipe do Windows (`\\.\pipe\sp_remote_control`): comandos em texto UTF-8 (`DoPlaySound(3, true, true)`, `DoStopSound()`, `GetSoundlist()`, ...) com respostas no estilo HTTP (`R-200` = sucesso). É o mesmo mecanismo usado pelas integrações oficiais de Stream Deck e Touch Portal.

Alternativas descartadas:

- **Atalhos de teclado globais** — frágeis (conflitos, dependem de foco/registro), sem feedback de erro e sem acesso à lista de sons.
- **Automação de UI / mensagens de janela** — quebra a cada atualização do SoundPad.
- **CLI (`Soundpad -rc comando`)** — usa o mesmo pipe por baixo, mas cria um processo por acionamento (latência e custo maiores).

O named pipe é documentado, estável entre versões (inclusive a da Steam), tem latência de milissegundos e devolve códigos de resposta — permitindo tratar erros de verdade.

### Runtime: Node.js (não HTML)

O Ulanzi Studio suporta plugins HTML (WebView) e Node.js. O modo HTML não tem acesso a named pipes, então o serviço principal roda em Node.js (`plugin/app.js`), lançado pelo próprio Ulanzi Studio. A interface de configuração (Property Inspector) é HTML, como manda o SDK.

### Latência

- Conexão **persistente** com o pipe (não abre/fecha por comando).
- `setNoDelay` no socket e fila de comandos serializada (o protocolo é requisição→resposta).
- Caminho do aperto de botão: WebSocket local → 1 escrita no pipe. Na prática, poucos milissegundos.

### Robustez / longos períodos de uso

- **Reconexão automática**: se o SoundPad fecha, o cliente tenta reconectar a cada 4 s, silenciosamente. Quando volta, os ícones das teclas se atualizam sozinhos.
- **Timeout por comando** (2 s): uma conexão zumbi é derrubada e refeita.
- **Baixo consumo**: sem polling quando conectado (eventos do socket detectam a queda); um único timer de 4 s apenas enquanto desconectado.
- `uncaughtException`/`unhandledRejection` logados sem derrubar o processo.

### Tratamento de erros

| Situação | Comportamento |
|---|---|
| SoundPad fechado / não instalado | Ícone de desconectado nas teclas; toast "O SoundPad não está aberto..." ao apertar; PI mostra status vermelho |
| SoundPad abrindo | Reconexão automática em ≤ 4 s; o aperto de tecla também força tentativa imediata |
| Tecla sem som configurado | Alerta na tecla + toast pedindo configuração |
| Comando rejeitado (ex.: som inexistente → `R-404`) | Alerta na tecla + toast + log com a resposta exata |
| Perda de conexão no meio do uso | Toast único "Conexão com o SoundPad perdida" + ícones atualizados |
| Sem permissão de escrita p/ log em arquivo | Logger degrada para console sem quebrar |

Toasts repetidos são suprimidos por 4 s para não inundar a tela.

---

## Estrutura do projeto

```
ulanzi-soundpad-plugin/
├── com.ulanzi.soundpad.ulanziPlugin/      # o plugin em si (o que é instalado)
│   ├── manifest.json                      # metadados + 6 ações
│   ├── en.json / pt_BR.json / pt_PT.json  # localização
│   ├── plugin/                            # serviço principal (Node.js, CommonJS)
│   │   ├── app.js                         # orquestração: eventos Ulanzi ⇄ SoundPad
│   │   ├── logger.js                      # log em arquivo + console + log do host
│   │   ├── libs/                          # SDK Ulanzi portado p/ CommonJS
│   │   │   ├── constants.js               #   eventos do protocolo V2.1.2
│   │   │   ├── utils.js                   #   utilitários (caminho do plugin, i18n…)
│   │   │   └── ulanziApi.js               #   cliente WebSocket do Ulanzi Studio
│   │   ├── soundpad/
│   │   │   └── soundpadClient.js          # cliente do named pipe do SoundPad
│   │   └── actions/
│   │       └── soundpadAction.js          # lógica por tecla (1 classe p/ os 6 tipos)
│   ├── property-inspector/                # UI de configuração (HTML)
│   │   ├── pi-common.js                   # lógica compartilhada dos PIs
│   │   ├── playSound/  random/  simple/   # telas por tipo de ação
│   ├── libs/                              # SDK de browser oficial (copiado do SDK)
│   ├── assets/                            # ícones gerados (tools/make-icons.ps1)
│   └── node_modules/ws/                   # única dependência, vendorada
├── install.ps1                            # instalação local
├── installer/setup.iss                    # instalador Inno Setup p/ distribuição
└── tools/
    ├── make-icons.ps1                     # regenera os ícones (GDI+)
    └── test-soundpad.js                   # teste de integração do cliente do pipe
```

A separação pedida está em camadas: `soundpad/` só conhece o SoundPad, `libs/` só conhece o Ulanzi, `actions/` + `app.js` fazem a ponte.

---

## Logs e depuração

- **Log do plugin**: `com.ulanzi.soundpad.ulanziPlugin/logs/plugin.log` (rotaciona em 1 MB). Erros e avisos também vão para o log do host em `%APPDATA%\Ulanzi\UlanziDeck\logs\com.ulanzi.ulanzistudio.soundpad.log`.
- **Teste do cliente SoundPad sem a controladora** (precisa de Node.js):
  ```
  node tools\test-soundpad.js          # somente leitura (versão, lista, status)
  node tools\test-soundpad.js --play   # também toca e para o primeiro som
  ```
- **Depurar o serviço Node**: adicione `"Inspect": "--inspect=127.0.0.1:9201"` no `manifest.json` e conecte o Chrome DevTools (`chrome://inspect`).
- **Log de chamadas no lado do SoundPad**: regedit → `HKCU\SOFTWARE\Leppsoft\Soundpad\MainFrame` → `logRcCalls = 1` → menu Help ▶ Show logs.

---

## Melhorias futuras

- **Ícone da tecla com o nome do som** (renderizar título no canvas e enviar via `setBaseDataIcon`).
- **Sons por categoria** (`DoPlaySoundFromCategory`) e aleatório por categoria (`DoPlayRandomSoundFromCategory`).
- **Feedback de reprodução em tempo real**: pausar/tocar refletido no ícone (polling leve de `GetPlayStatus` apenas com tecla visível).
- **Controle de volume/mute** (`SetVolume`, `DoToggleMute`) — ótimo candidato para o dial de modelos com knob.
- **Gravação** (`DoStartRecording`/`DoStopRecording`).
- **Busca de som por nome** no Property Inspector (filtro na lista).
- **macOS**: não aplicável — o SoundPad é exclusivo do Windows.

## Licença / créditos

- SDK e bibliotecas de browser: [UlanziDeckPlugin-SDK](https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK) (Apache-2.0).
- Interface de controle remoto: [Leppsoft SoundPad](https://www.leppsoft.com/soundpad/en/rc/).
- `ws` (MIT), vendorado em `node_modules/`.
