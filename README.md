# Iniciativa Castelo Celeste — 1.0 oficial

Extensão de Owlbear Rodeo em português, criada para reunir ferramentas da mesa em um painel integrado. A versão pública 1.0 oficial usa o identificador técnico 1.4.19 para preservar atualizações monotônicas. O histórico técnico continua acessível; consulte [CHANGELOG-1.0.md](CHANGELOG-1.0.md).

## Instalação e atualização

Adicione **uma única vez** pelo endereço permanente:

https://darksider22.github.io/iniciativa-da-sociedade/manifest.json

Habilite a extensão na sala. Não instale os manifests de laboratório nem acrescente parâmetros de versão ao link permanente: o Owlbear pode interpretar endereços diferentes como extensões diferentes. Atualizações preservam o endereço, o namespace dos metadados e os dados existentes.

O manifest permanente aponta a duas páginas estáveis, que carregam módulos versionados exclusivos; versões históricas continuam acessíveis aos clientes que ainda guardam o manifest anterior. O GitHub Pages pode servir o manifest/páginas estáveis em cache por alguns minutos (até aproximadamente 10 minutos); depois recarregue a sala. Não é necessário reinstalar a cada versão. O provedor não permite controlar o TTL HTTP desses arquivos diretamente.

## Ferramentas

- **Iniciativa:** cadastro de tokens, ordem, rodada, turno, retratos, nome definido no próprio token e brilho de contorno do ativo reforçado, mantendo os atributos em primeiro plano. O GM vê a lista completa e os jogadores veem entradas detectadas, sem alterar a ordem real. Jogadores podem alterar o brilho de seus próprios tokens.
- **Atributos:** PV/PM atuais e máximos, Defesa e RD, barras empilhadas, números centralizados, visibilidade por perfil e morte visual. Valores atuais podem exceder o máximo; curas automáticas não aumentam PV acima do máximo. Nos campos, +20 soma, -10 subtrai, =-10 define negativo; número sem sinal define e vazio remove. Alterações são salvas ao perder o foco.
- **Duplicação:** ao copiar um token na mesma cena, PV, PM, Defesa, RD e configurações básicas de visibilidade acompanham a duplicata se houver um mestre conectado. Iniciativa e percurso continuam independentes.
- **Tamanho, posição e voo:** altura física proporcional à grade, altitude em metros e símbolo de asa; colisão automática no modo nativo Movimento, considerando tamanho, altitude, camadas nativas e permissões. Laço e outras ferramentas permanecem nativos; o arraste de fundo move a câmera. Enxame e diferença de ≥3 categorias permitem sobreposição conforme as regras desta mesa. Criaturas menores aparecem acima das maiores na mesma camada.
- **Percurso:** distância informativa na lista da iniciativa, proporcional ao grid, sem bloqueio por orçamento de movimento; voltar à origem do turno (posição e altitude) zera o contador. O controle opcional de diagonal vertical combina etapas consecutivas durante o intervalo em que estiver ligado; subida custa o dobro, descida metade, diagonal ascendente o triplo e descendente o custo normal.
- **Auras:** alcance e aparência personalizados; DEF efetiva dinâmica; cura automática no início do turno do portador para todos os alvos válidos dentro do alcance, com opção de incluir o portador. As auras são salvas automaticamente. Cura, Defesa e sustentação configuradas são aplicadas automaticamente enquanto a aura estiver ativa, sem uma segunda chave de automação. O dono pode editar auras do próprio token criadas pelo mestre, inclusive automações, exceto auras privadas do mestre; o mestre pode editar todas. O mestre pode definir a aliança independentemente da visibilidade dos atributos; a mesma aliança vale para auras e colisão. Auras sustentadas descontam PM no início do turno; não são sustentadas caso o portador comece o turno inconsciente. A cura nunca recupera uma criatura morta.
- **Testes estendidos:** modo individual e opção coletiva para perigos complexos; marcações na iniciativa são contabilizadas na rodada seguinte.

- **Configuração rápida:** ao adicionar um token pelo dock nativo, o mestre escolhe ocultação/aliança; mestre e jogador podem informar nome opcional, tamanho, altitude, atributos, Enxame e Furtividade. Durante a configuração, o token fica temporariamente oculto após a notificação de inserção. A SDK não permite impedir o primeiro frame anterior à notificação. A visibilidade desejada é restaurada ao concluir, cancelar ou recuperar uma configuração pendente. Cópias e tokens existentes não abrem o cadastro.
- **Furtividade e Percepção:** o original permanece compartilhado e com olho nativo temporariamente oculto. Réplicas locais são exibidas apenas a observadores autorizados; o mestre sempre vê os originais na iniciativa e controla ocultação manual própria. No turno de uma ameaça do mestre, a extensão usa exclusivamente a percepção da ameaça; nos turnos dos jogadores volta à visão completa. A opção Percepção às cegas ignora Furtividade dentro do alcance configurado em metros. O original é visualmente transparente e sem interação durante a furtividade, preservando imagem, texto, posição e ID para restauração. A percepção às cegas exige sobreposição real com o campo circular, sem revelar por mero contato na borda. Mestre e jogadores devem recarregar a sala após atualizar. Percepção igual ou superior à Furtividade detecta; Aliados veem pode permitir visão por aliança. Use **Restaurar furtivos** nas configurações de mestre antes de desabilitar a extensão. A ocultação é de interface, não isolamento criptográfico: a SDK mantém itens e metadados compartilhados, e outras extensões podem aplicar suas próprias regras. O movimento da réplica é validado no original; a distância segue o segmento final aprovado.
- **Desempenho:** mudanças são reconciliadas por diferenças em vez de regravar estados iguais. Eventos de posição ou metadados irrelevantes não redesenham toda a iniciativa nem disparam gravações de ordenação visual. A extensão preserva o namespace, os IDs e demais dados existentes; não execute duas versões ao mesmo tempo.

## Publicação

Publique novos módulos e HTML versionados, execute a suíte de regressão e teste numa sala de laboratório antes de atualizar o manifest permanente. Mantenha os HTML estáveis compatíveis com versões previamente instaladas. Não altere o namespace de dados nem remova arquivos históricos ainda usados por instalações antigas. Versões de teste não devem ser habilitadas junto com a versão estável.


## Histórico

O [CHANGELOG-1.0.md](CHANGELOG-1.0.md) registra os pré-lançamentos públicos 0.x vinculados aos respectivos identificadores técnicos e a versão 1.0 oficial. As notas originais de 1.4.6 e 1.4.7 abaixo permanecem como registro histórico, não como documentação atual.

### 1.4.6 — Encaixe na grade e deslocamento vertical

Em grade quadrada, a área de colisão de cada token combatente é alinhada às casas da cena. Tokens de dimensão par ficam centrados em um cruzamento; dimensões ímpares ficam centradas em uma casa. A regra usa a geometria da imagem, inclusive pivôs deslocados, e o snap nativo do Owlbear. O alinhamento ao carregar a cena preserva tokens travados e evita introduzir sobreposições. Movimentos posteriores são validados pela colisão antes de confirmar o encaixe. No contador de percurso, subida vertical custa o dobro e diagonal ascendente o triplo; descida vertical custa metade e diagonal descendente o custo normal (Tormenta20 Jogo do Ano, p. 238). O interruptor por token **Tracker de diagonal vertical** combina etapas horizontais e verticais enquanto está ligado. Ao desligar, o valor acumulado fica salvo e etapas futuras são independentes. Não há limite automático de deslocamento.

### 1.4.7 — Configuração rápida de tokens
Ao inserir uma nova imagem da camada Personagem ou Montaria, o autor recebe um assistente. Mestre: primeira etapa para ocultar (aplicado após a inserção, ao continuar) e declarar aliança, com inimigo como padrão. Mestre e jogador: segunda etapa com tamanho e atributos (PV/PM atuais e máximos, DEF/RD) e altitude ajustada à unidade da grade. Se só o máximo é preenchido, o valor atual recebe o máximo. Valores em branco não definem atributos. Pular mantém o já configurado. Os jogadores só podem configurar seus próprios tokens visíveis; a edição é validada pelo mestre líder, que precisa estar conectado. O assistente ignora itens existentes ao carregar a cena, cópias identificadas pelos marcadores de atributos e as demais camadas. Altura/tamanho que introduzem colisão são recusados. O Owlbear só notifica a extensão depois da inserção; ocultar no assistente não garante sigilo antes dessa notificação.

O manifest permanente agora usa index-stable.html e background-stable.html com assets JS versionados; não é utilizado redirecionamento. Instalações que ainda guardam o manifest de uma versão anterior podem exigir uma atualização ou reinstalação única para adotar as páginas permanentes. Os manifests de laboratório usam HTML versionados. Não rode as duas versões juntas.
