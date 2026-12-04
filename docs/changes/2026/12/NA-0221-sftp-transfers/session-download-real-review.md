# NA-0221 — Download integrado e regressão PTY

Registro: 2026-12-04T09:05:40-03:00. Candidato baseado em100c950a5992c8c9be8d34fe3be75e26d86b43c7 com alterações locais; SHAfinal será ligado ao PR e gate pós-commit.

## Resultado observado

Ran: gateway e frontend candidatos em processos locais exclusivos, API/DB locais reais, usuário autorizado local e hostOpenSSH descartável com fingerprint verificado. `test:terminal-pty:real` passou para top e htop, sem achados e com dimensões xterm/stty iguais. A rodada final carregou o guard debackpressure no gateway.

Ran: interface real abriu sessão, listou diretório por SFTP e baixou arquivo binário de65.537bytes com nomeUnicode. Arquivo salvo igualbyteabyte eSHA256 igual;3respostasWS(start+2blocos),0requisiçõesRESTde download. Gateway anuncioucapacidade. Semmock deAPI/DB nesteensaiodireto. O ensaioagente é independente e está em [agent-download-independent-review.md](agent-download-independent-review.md); não afirmar uma única execução UI+agente+DBreal.

Ran: `test:terminal-experience:web` PASS no frontendatual. Primeirodisparo falhou porVite iniciado nocwdincorreto; após correçãohouveERR_NETWORK_CHANGED durantecriação de redesDocker. Rodada comredeestável passou semsuprimirasserções. Não há causa de produtocomprovada parafalhasdesetup. O roteiro deUIreal inicialmente procurou arquivo na raiz emvezde/config; foi corrigido e passou, semmudança deproduto.

## Limpeza e evidências

Hostdescartável arquivado, credencial apagada,0sessões ativas; contêiner eprocessosgateway/frontendprivados encerrados, perfilChromium e arquivos de credencial removidos. Auditorias e relatórios preservados. NenhumaVPS acessada.

Evidências privadas: `.tmp/NA-0221-pty/summary.json`, `reports/top.json`, `reports/htop.json`, `download-ui-result.json`, `final-suite-exit.json` e `cleanup.json`; regressão `.tmp/NA-0221-session-terminal-experience.json`. Scriptsbootstrap e logsprivados permanecem em.tmp, semdados noGit.

## Limites

Não é teste de carga nem aprovação integral do novoSHA. Browserbuffer limitado32MiB, semretomada; limpeza/cancelamento não encerraPTY. Manual/homologação humana anterior é evidênciaseparada. Planned: validate:sonar eCIcompletos depoisdocommit.

## Hashes das fontes na validação

- `apps/backend/src/modules/ssh/session-files.ts`: `a708a55f68cc457198a27bf271c45c75af7037c23be81a93a95082571ce110a0`.
- `apps/backend/src/modules/ssh/session-file-downloads.ts`: `e46f9b7104909e58527c0919c701ec9302c927a8eda9e8a6ffa108aa9773ea29`.
- `apps/backend/src/modules/ssh/ssh.gateway.ts`: `56979d3c5e84ce961c735608c39ef5ab2b90ca941945f0e476b76a0ccf53d959`.
- `apps/frontend/src/composables/useTerminal.ts`: `4c2129747871923fbd4af9d3cbc791f2e24f454601fded59b18ec9fd0a16aa6a`.
- `apps/frontend/src/components/FileManager.vue`: `1201bdcfc99f6e24d1f42df18b8c166d38662ba1f26ed66d4953fba099ac8569`.
- `apps/frontend/src/services/terminal-sftp-channel.service.ts`: `63f07072db79eb33d267645dea74f80c71d83a6c94dc1fc5f79c5ff07ebe7509`.
- `apps/frontend/src/services/terminal-sftp-download.service.ts`: `5780c76656527fd43ebb9753a1b1135dff39fadb6a08257c3fbb154d179f4c79`.
