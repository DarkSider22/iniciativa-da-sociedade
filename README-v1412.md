# Castelo Celeste — laboratório 1.4.12

Patch restrito ao modo de movimentação, sobre a versão 1.4.11:
- Colisão automática registra modo apenas no movimento nativo, não no laço de seleção e nem em outras ferramentas.
- Autoativação quando o SDK informa modo nativo de movimento; modo desconhecido ou de terceiros é preservado. O SDK não permite alterar diretamente defaultMode de uma ferramenta nativa, então o indicador do modo customizado pode permanecer no grupo Movimento.
- A prévia de arraste dos tokens compartilhados passa pelo bloqueio de contato durante DragMove, com validação autoritativa no final. Desativar a colisão na cena remove o modo extra; reativar restaura.
- Tokens furtivos locais são delegados ao arraste local nativo e validados no commit do original. A API de interações amostra atualizações para a rede; por privacidade não se envia proxy local à interação. Logo, ainda não há garantia de bloqueio visual em tempo real para proxies furtivos. A colisão autoritativa permanece no fim do arraste.
- Mantém o cadastro, Enxame, iniciativa, furtividade, grades, tamanhos, auras e demais recursos 1.4.11.

Testes locais: modos Move, Select, lasso, desenho e desconhecido; troca de modo e reativação; preview restrita antes do fim do arraste e validação no final; no proxy, nenhum item local transmitido via interação de rede e commit autenticado. Os identificadores observados na interface do Owlbear são sanitizados, então a ativação exata deve ser confirmada ao vivo antes de promover esta versão.
