# Castelo Celeste — laboratório técnico 1.4.15 (câmera)

Correção isolada sobre a 1.4.14: se a ferramenta Movimento ativa o modo de colisão e o Owlbear chama o manipulador personalizado para um arraste sem token atingido, a extensão move apenas a câmera do usuário. Antes, o manipulador retornava sem executar a operação de pan.

O filtro nativo continua delegando arrastes de itens não combatentes e proxies furtivos ao Movimento do Owlbear. O fallback só responde a arrastes sem alvo ou, se o host enviar esse evento, ao mapa bloqueado. Não registra interceptores globais, não altera seleção, laço, zoom, token, mapa, iniciativa, estado compartilhado ou metadados. O zoom atual permanece constante, e uma mudança de zoom ou cancelamento do gesto interrompe o fallback. A API documentada de viewport é usada para identificar o sistema de coordenadas e mover a câmera; se a transformação não for reconhecida, não se inventa uma posição. Apenas uma atualização de viewport de cada vez; amostras de ponteiro que podem estar desatualizadas durante a gravação são descartadas para evitar saltos e movimento acumulado.

Testes locais:
- `node tests/drag-pan-v1415.mjs`: GM/PLAYER, zoom fracionário e 2×, convenções de posição de câmera, mapa bloqueado, tela vazia, cancelamento, amostras durante gravação, preservação de lasso/Select e prévia/commit de colisão em tokens.
- `node tests/stealth-proxy-drag-v1415.mjs`: delegação nativa local, sem transmissão de prévia de proxy nem alteração direta de original; validação das permissões.

Referências oficiais: https://docs.owlbear.rodeo/extensions/apis/tool/ , https://docs.owlbear.rodeo/extensions/apis/viewport/ e https://docs.owlbear.rodeo/extensions/reference/filters/.

Validar arraste de fundo no Owlbear real, inclusive em diferentes zooms e com convidado, antes de promover o laboratório. Nenhuma alteração da versão estável realizada.
