# Castelo Celeste — histórico da versão pública

A numeração histórica abaixo foi reclassificada como pré-lançamentos **0.x** por solicitação do projeto. O código, os commits, os manifestos técnicos e os endereços anteriores permanecem preservados. A versão pública **1.0 oficial** é identificada tecnicamente como 1.4.15 para que a atualização no Owlbear seja monotônica e não pareça um downgrade. A versão pública usa o endereço permanente; a promoção só deve ocorrer após validação do laboratório.

## Pré-lançamentos

| Histórico público | Versão técnica | Mudanças principais |
|---|---|---|
| 0.0 | 1.0 inicial | Iniciativa da Sociedade; identidade Castelo Celeste. |
| 0.0.1 | 1.0.1 | Emblema e ícone refinados. |
| 0.0.2 | 1.0.2 | Ações de iniciativa nos tokens. |
| 0.0.3 | 1.0.3 | Correção do cache de comandos. |
| 0.0.4 | 1.0.4 | Jogadores e menu contextual alternante. |
| 0.0.5 | 1.0.5 | Indicador e menu por token. |
| 0.0.6 | 1.0.6 | Brilho do token ativo. |
| 0.0.7 | 1.0.7 | Contorno pela silhueta do token. |
| 0.0.8 | 1.0.8 | Contornos vetoriais nativos e publicação no link permanente. |
| 0.0.9 | 1.0.9 | Troca automática do turno ao alterar iniciativa; URLs permanentes de painel e background. |
| 0.1.0 | 1.1.0 | PV, PM, Defesa e indicador de morte. |
| 0.1.1 | 1.1.1 | Halo atualizado ao redimensionar token. |
| 0.1.2 | 1.1.2 | Edição contextual; barras compactas. |
| 0.1.3 | 1.1.3 | Emblemas DEF e RD. |
| 0.1.4 | 1.1.4 | Brilho e leitura de PV/PM. |
| 0.1.5 | 1.1.5 | Cores individuais e texto central. |
| 0.1.6 | 1.1.6 | Números centralizados nas barras, cores por dono e ajustes de pixels. |
| 0.1.7 | 1.1.7 | Glifos completos e sem recortes. |
| 0.2.0 | 1.2.0 | Auras nativas por token. |
| 0.3.0 | 1.3.0 | Tamanho, voo, colisão, deslocamento, testes e camadas nativas. |
| 0.3.1 | 1.3.1 | Perigos complexos coletivos, voo e editor compacto. |
| 0.4.0 | 1.4.0 | Automação de auras e cura. |
| 0.4.1 | 1.4.1 | Auras automáticas, mobilidade, colisão e modo combate. |
| 0.4.2 | 1.4.2 | Ferramenta de colisão durante arraste. |
| 0.4.3 | 1.4.3 | Seletor nativo de colisão, testes individuais/coletivos, autosave e menu compacto. |
| 0.4.4 | 1.4.4 | Percurso, auras, cópia de atributos e desempenho; limite de deslocamento removido, mantendo o tracker informativo. |
| 0.4.5 | 1.4.5 | Alianças compartilhadas entre auras e colisão, cura do portador, correções de cache. |
| 0.4.6 | 1.4.6 | Encaixe por tamanho, deslocamento vertical, alternância diagonal. |
| 0.4.7 | 1.4.7 | Cadastro rápido de novos tokens do mestre/jogador. |
| 0.4.8 | 1.4.8 | Furtividade e Percepção com visibilidade controlada por observador, réplicas locais. |
| 0.4.9 | 1.4.9 | Encaixe de grades ímpares/pares, redimensionamento físico e tamanho automático; aliança de auras independente da privacidade. |
| 0.4.10 | 1.4.10 | Candidato local: iniciativa normal do GM e visão do jogador por percepção, dono, aliados e ocultação manual. Incorporado em 0.4.11, sem manifesto público próprio. |
| 0.4.11 | 1.4.11 | Cadastro com ocultação temporária, Furtividade inicial e Enxame; exceção de colisão com diferença ≥3 categorias. |
| 0.4.12 | 1.4.12 | Colisão ao mover, autoativação no modo nativo Movimento; laço/retângulo preservados; preview de proxies furtivos não transmitido à rede. |
| 0.4.13 | 1.4.13 | Nome nativo na iniciativa e nome opcional no cadastro rápido; fluxo GM/PLAYER. |
| 0.4.14 | 1.4.14 | Profundidade visual por tamanho na mesma camada, correções de réplicas e renderização incremental do painel; testes de performance. |

## 1.0 oficial — versão técnica 1.4.15

- Nome exibido na iniciativa acompanha o texto nativo definido no token; renomear ou apagar atualiza a mesma linha; sem texto nativo, usa o nome do arquivo.
- Nome opcional no cadastro rápido, para mestre e jogador.
- Tokens menores à frente dos maiores dentro da mesma camada nativa, preservando a ordem dos tokens de mesmo tamanho e sincronizando a profundidade dos proxies furtivos.
- Renderização incremental do painel e reconciliação sem novas gravações quando apenas posição ou metadados irrelevantes mudam.
- Arraste de fundo no modo Movimento via fallback de câmera local, sem modificar tokens nem interferir no laço de seleção.
- Todos os recursos integrados das versões anteriores, com estados, dados e IDs preservados.

## Endereços preservados

- Estável/permanente: https://darksider22.github.io/iniciativa-da-sociedade/manifest.json
- Laboratórios publicados: https://darksider22.github.io/iniciativa-da-sociedade/manifest-lab148.json, https://darksider22.github.io/iniciativa-da-sociedade/manifest-lab149.json, https://darksider22.github.io/iniciativa-da-sociedade/manifest-lab1411.json, https://darksider22.github.io/iniciativa-da-sociedade/manifest-lab1412.json
- Laboratórios das últimas revisões: manifest-lab1413.json, manifest-lab1414.json e manifest-lab1415.json (separados do link permanente).

O código histórico é consultável em https://github.com/DarkSider22/iniciativa-da-sociedade/commits/main/ . A tabela usa a identificação técnica dos commits/manifestos e os registros de cada iteração local. Mais de uma build laboratorial pode compartilhar o mesmo número; não foram criadas versões artificiais para distinguir esses commits.

### Revisão técnica 1.4.16
- Auras sustentadas cobram PM no início do turno; se o portador começar inconsciente ou não puder pagar, a aura é desativada. Cura não afeta mortos.
- Furtividade local assume a visão da ameaça ativa no turno do mestre; percepção às cegas com alcance configurável em metros. Originais ocultos pelo Owlbear podem permanecer translúcidos para GMs.
- Suítes de regressão automatizadas: 58 passaram; duas suítes históricas permanecem com falhas preexistentes. Validação visual real será feita pelo mestre e jogador.

### Revisão técnica 1.4.17
- Furtividade: ocultação completa do original, inclusive para o mestre no turno de uma ameaça; aparência original preservada para restauração e réplicas autorizadas.
- Percepção às cegas: campo circular estrito; criaturas fora da área não são detectadas por esse recurso.
- Auras com salvamento automático; edição pelo dono (incluindo automação e auras públicas criadas pelo mestre) e pelo mestre em todos os tokens; auras privadas permanecem protegidas.
- Testes novos de lógica e interface simulada; ocultação/restauração do original confirmada em uma sala de teste real.

### Revisão técnica 1.4.18
- Contorno do turno atual com intensidade reforçada e atrás das barras de atributos, preservando as cores configuradas e a silhueta do token.

### Revisão técnica 1.4.19
- Removida a chave redundante de automação da aura. Cura, Defesa e sustentação configuradas funcionam automaticamente enquanto a aura estiver ativa; desativar a aura suspende efeitos e custos.

### Revisão técnica 1.4.20
- Defesa de aura: maior bônus efetivamente recebido mantém-se até reiniciar o combate, não muda a Defesa base; a regra de alcance antiga fica preservada no código de backup. Reiniciar limpa o registro; auras já sobrepostas precisam de nova exposição. Cura e sustentação permanecem inalteradas.
- Ferramenta Áreas: cone, linha, esfera/círculo e quadrado/cubo. Regra do Castelo padrão (grade quadrada, 50% de cobertura, cones cardinais 60° e diagonais 90°, sem o conjurador, esferas em cantos). Lista todos os alvos visíveis sem aplicar dano. Coberturas alternativas para outras mesas; grades não compatíveis com estimativa sinalizada.

### Revisão técnica 1.4.21
- Prévia de áreas visível durante o arrasto e sincronizada entre participantes; destaque dos alvos detectáveis, sem alterar atributos.
- Seleção nativa de formas pela barra superior, cone padrão de 60°, dimensões e espessura de contorno ajustáveis.
- O brilho do turno continua sendo calculado a partir da área transparente da imagem, com curvas suavizadas externamente, e sem alteração da mídia original.
- Símbolo Zzz nos tokens inconscientes (PV ≤ 0 sem atingir o limiar de morte), preservando o indicador de morte.
- Opção de área persistente: identifica também tokens que atravessaram a zona; a marca de passagem termina no final do turno do próprio token. Reiniciar o combate limpa as passagens.

### Revisão técnica 1.4.22
- Correção do HTML estável do painel para carregar os seletores de áreas atuais.
- Limpeza da rotina de renderização: reúso de cobertura calculada, nenhuma atualização local para formas idênticas e heartbeat sem redesenho desnecessário. Arquivos históricos preservados.

### Revisão técnica 1.4.23
- Áreas de magia passam a funcionar como desenhos nativos: tamanho definido pelo arrasto, prévia compartilhada, seleção e remoção diretamente no mapa, múltiplas áreas simultâneas e persistência na cena. A geometria mantém as regras do Castelo; alvos visíveis continuam marcados individualmente. Reiniciar combate remove áreas e marcas.

### Revisão técnica 1.4.24
- Mestre usa Movimento nativo por padrão para redimensionar, girar, editar e excluir tokens. A colisão por prévia permanece como modo opcional; a validação compartilhada dos movimentos continua.
- Mestre pode redimensionar pelo editor de tamanho mesmo quando o token está bloqueado, preservando o bloqueio. Réplicas furtivas aceitam transformações autorizadas do mestre e encaminham ao original; jogadores mantêm suas restrições.
- A ação de exclusão explícita do mestre resolve seleção de réplicas para o token original. Clicar na ferramenta Áreas também permite seleção normal.

## 1.4.25
- Seleção de apresentação furtiva do mestre redirecionada ao ID compartilhado para os comandos nativos do Owlbear; nenhuma exclusão inferida da ausência de uma réplica.
- Background versionado no manifest permanente para reduzir problemas de cache.
