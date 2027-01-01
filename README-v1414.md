# Castelo Celeste — laboratório técnico 1.4.14

Sobre o candidato público 1.0 (técnico 1.4.13), esta revisão organiza a profundidade visual dos tokens: criaturas de categorias menores aparecem acima das maiores na **mesma camada nativa** do Owlbear Rodeo. Isso facilita selecionar um token pequeno dentro do espaço de um Colossal, sem transformar a camada de nenhum item.

- Personagem e Montaria são ordenados independentemente. Props participam somente quando marcados explicitamente para combate ou na iniciativa. Mapas, desenhos, anexos, efeitos, réplicas locais e objetos não combatentes não são reordenados como originais.
- A categoria é obtida da mesma geometria/tamanho usados pelo sistema de colisão. Entre tokens da mesma categoria, a ordem nativa relativa é preservada.
- A ordenação é cosmética: não mexe em posição, tamanho, altitude, visibilidade, bloqueio, seleção ou iniciativa. Tokens travados continuam travados.
- Em grupos com tamanhos diferentes, o reposicionamento automático de profundidade do Owlbear é desabilitado nos combatentes pertinentes, para selecionar/mover um token maior não encobrir o menor. O estado anterior desse sinalizador é guardado e restaurado quando o token deixa de participar de um grupo misto; sinalizadores já habilitados pelo usuário não são assumidos pela extensão.
- O mestre líder reconcilia somente mudanças relevantes de tamanho, camada ou profundidade; o mesmo estado não gera novas gravações. A movimentação comum não provoca leituras ou gravações adicionais da ordenação. O proxy furtivo replica o zIndex do original, sem ser removido/recriado quando apenas esse valor muda, e sua movimentação pendente é preservada.

## Verificação

- `node tests/token-depth-v1414.mjs`: ranks, empates, ordenação relativa, camadas, exclusões, GM líder, sinalizadores, clones e 500 notificações de movimento/seleção sem novas leituras ou gravações.
- `node tests/stealth-proxy-runtime-v1414.mjs`: profundidade do proxy atualizada sem reconstruir o item nem descartar seu movimento pendente, além das regressões de sigilo, permissões, validação, reconexão e limpeza.

A API oficial documenta o zIndex por camada e o sinalizador de desativação da profundidade automática: https://docs.owlbear.rodeo/extensions/reference/items/item/. A validação visual/seleção no Owlbear real permanece necessária antes da promoção; este manifesto não substitui o endereço estável.

## Desempenho do painel
O painel ignora eventos de metadados irrelevantes, conserva o cache de geometria/auras quando nada relevante mudou, atualiza somente os elementos visuais alterados. Cenário sintético com 200 tokens e 30 eventos de outros metadados: 371,6 ms para 43,7 ms; 30.180 escritas de texto, 18.000 toggles de classe, 30 chamadas de contador e 30.150 leituras de geometria reduziram a zero. O teste mede um ambiente DOM simulado, não o FPS real do navegador. Todos os recursos permanecem ativos.
