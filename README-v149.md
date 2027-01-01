# Candidato 1.4.9 — correção do encaixe
Não é a versão estável. A versão de laboratório 1.4.8 continua disponível e intacta. Não habilite as duas juntas.
 
A consulta nativa do grid passou a solicitar somente o centro da célula (useCorners=false, useCenter=true), obtendo o vértice equivalente meio passo antes. A versão anterior solicitava cantos; se o host ignorasse o parâmetro useCenter=false, podia receber um centro e interpretá-lo incorretamente como vértice. Isso foi reproduzido em simulação do SDK. A API real da sala do usuário ainda não foi inspecionada, portanto a hipótese não está confirmada para aquele cliente. A paridade do snap utiliza o centro geométrico real da imagem e o tamanho da pegada: 1/3 casas centro de casa, 2/6 casas cruzamento, preservando pivô, rotação, escala e altitude. A mesma função é utilizada pelo arraste normal, arraste de furtivo e autoridade compartilhada.
 
Caso o ajuste inicial de um token existente seja bloqueado por ocupação, o ajuste é tentado de novo quando a posição mais próxima passa a estar livre, sem mover um token para outra casa arbitrária nem contabilizar a correção administrativa como deslocamento. Nas novas inserções/duplicações, é procurado o encaixe legal mais próximo até oito casas quando o local está ocupado, inclusive para Colossal. Se o local estiver totalmente lotado, alerta sem deslocar terceiros. Tokens travados e camadas não combatentes não são deslocados.
 
Validação automatizada: fixtures de API antiga reproduzem inversão de paridade; tamanhos automáticos 1/2/3/6, DPI diferente do mapa, pivô deslocado, rotação, offsets fracionários, coordenadas negativas, altitude, geometria da aura, arraste normal e proxy, retorno à origem, colisão, mudança de tamanho e duplicação; regressões da 1.4.8. O teste em Owlbear real deve ser repetido por mestre e jogador antes de aprovar estabilidade.
 
Instalação exclusivamente em sala de laboratório: https://darksider22.github.io/iniciativa-da-sociedade/manifest-lab149.json (após publicar os arquivos). Desabilite 1.4.8 e 1.4.7 na sala de teste. Antes de desabilitar 1.4.8, limpe os furtivos pela opção Restaurar furtivos, se houver, para que nenhum original permaneça oculto involuntariamente.

## Tamanho físico e modo automático
Escolher uma categoria redimensiona a imagem real proporcionalmente, preserva o pivô e alinha a pegada resultante à grade, após validação de colisão, travas, propriedade e permissões. Ao salvar, retorna a Automático, que mostra a categoria medida e acompanha o redimensionamento pelo Owlbear. Minúsculo e Pequeno mantêm pegada de 1×1, com diâmetros visuais menores que Médio. Configurações manuais legadas permanecem até o usuário escolher redimensionar/Automático ou alterar fisicamente a imagem. Ajustes administrativos de tamanho não acrescentam caminhada ao tracker; o registro de origem acompanha a mudança de paridade.

## Cura e Defesa por aliança
Aliança explícita continua prevalecendo. No modo automático, possuir um token como jogador conectado ou marcá-lo PC são condições de aliança; ocultar atributos não transforma um aliado em inimigo. A mesma resolução é usada por aura (DEF e cura), colisão e detecção de aliados na furtividade. A cura ocorre exclusivamente no começo de um novo turno do portador e respeita o limite máximo de PV e a opção de incluir o portador.

**Testes**: 18 suítes históricas e 11 suítes de integração do patch executadas, todas aprovadas. Não houve publicação/alteração da sala ativa nesta revisão.
