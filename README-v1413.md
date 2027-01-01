# Castelo Celeste — candidato à versão oficial 1.0

Identificação pública proposta: **1.0 oficial**. Para que o Owlbear continue recebendo atualizações sem interpretar a versão como um retrocesso, o manifest técnico de laboratório permanece **1.4.13**, com arquivos versionados próprios. A promoção ao endereço permanente só acontece após validação e aprovação; este documento não declara que a versão já foi publicada.

## Novidades sobre 1.4.12 técnica

- A iniciativa usa o nome exibido no próprio token: texto nativo simples ou rico, conforme o tipo armazenado pelo Owlbear. Espaços e quebras de linha são normalizados para leitura no painel; o nome do arquivo é apenas a alternativa quando não existe texto nativo. O texto escolhido pelo usuário não perde sufixos como “HD” ou “Animado”.
- Renomear ou limpar o nome no mapa atualiza a mesma linha de iniciativa e o seletor de atributos, sem recadastrar o token nem alterar sua iniciativa, ordem, turno, ID, PV, PM ou permissões.
- O cadastro rápido de novos tokens do mestre e do jogador inclui **Nome (opcional)**. Em branco mantém o texto nativo original. Ao preencher, o nome é salvo no texto do token em vez de renomear o arquivo, preservando o estilo do texto, o tipo de exibição e a posição. O limite é de 120 caracteres após normalizar espaços.
- O nome é gravado junto da conclusão autenticada do cadastro e da visibilidade/furtividade. Mantêm-se as regras existentes de proprietário, permissão da camada, mestre líder, cópias e tokens já existentes.

## Histórico e numeração

As versões técnicas 1.x anteriores são consideradas pré-lançamentos da versão pública 1.0. Para leitura do histórico, a versão pública equivalente usa o prefixo 0.x: por exemplo, técnica 1.4.7 = pré-lançamento 0.4.7, técnica 1.4.12 = pré-lançamento 0.4.12. Os manifests, IDs, nomes de arquivos e notas históricas não são reescritos.

- 0.4.6: grade, deslocamento vertical.
- 0.4.7: cadastro rápido de tokens.
- 0.4.8: furtividade, percepção, apresentações locais.
- 0.4.9: correções de grade, auras e alinhamento.
- 0.4.10: iniciativa e visualização por jogador/mestre.
- 0.4.11: cadastro oculto temporário, furtividade inicial, enxame e exceções por tamanho.
- 0.4.12: colisão automática no movimento nativo, preservando seleção.
- **1.0 oficial** (técnica 1.4.13): nome nativo na iniciativa e nome opcional no cadastro.

## Verificação

- `node tests/quick-token-setup-v1413.mjs`: autoridade e validação de novo token, nome opcional, GM/PLAYER, texto rico e simples, branco, tamanho, altitude, furtividade, aliança, permissões e recuperação.
- `node tests/token-name-dom-v1413.mjs GM` e `PLAYER`: painel real executado contra DOM/SDK simulados, atualização sem reordenação, nomes duplicados, texto rico, limpeza, fallback, visibilidade e ausência de gravação indevida.
- Mesmos comandos com argumento adicional `wizard`: fluxo visual/autoridade simulada de nome opcional.
- `tests/token-name-ui-v1413.cjs`: harness Playwright preparado; o binário Chromium não estava instalado no ambiente local desta validação, portanto esse teste de navegador real permanece a executar.

A lista histórica de arquivos e o endereço permanente continuam iguais. Não habilite laboratório e versão estável simultaneamente.
