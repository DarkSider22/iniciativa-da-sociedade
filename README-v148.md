# Iniciativa Castelo Celeste

Extensão de Owlbear Rodeo em português, criada para reunir ferramentas da mesa em um painel integrado.

## Instalação e atualização

Adicione **uma única vez** pelo endereço permanente:

https://darksider22.github.io/iniciativa-da-sociedade/manifest.json

Habilite a extensão na sala. Não instale os manifests de laboratório nem acrescente parâmetros de versão ao link permanente: o Owlbear pode interpretar endereços diferentes como extensões diferentes. Atualizações preservam o endereço, o namespace dos metadados e os dados existentes.

Ao publicar, o manifest aponta a arquivos versionados exclusivos, e as duas páginas estáveis continuam como compatibilidade para instalações que ainda guardam o manifest anterior. O GitHub Pages pode servir o manifest/páginas estáveis em cache por alguns minutos (até aproximadamente 10 minutos); depois recarregue a sala. Não é necessário reinstalar a cada versão. O provedor não permite controlar o TTL HTTP desses arquivos diretamente.

## Ferramentas

- **Iniciativa:** cadastro de tokens, ordem, rodada, turno, retratos e brilho de contorno do ativo. Jogadores podem alterar o brilho de seus próprios tokens.
- **Atributos:** PV/PM atuais e máximos, Defesa e RD, barras empilhadas, números centralizados, visibilidade por perfil e morte visual. Valores atuais podem exceder o máximo; curas automáticas não aumentam PV acima do máximo. Nos campos, +20 soma, -10 subtrai, =-10 define negativo; número sem sinal define e vazio remove. Alterações são salvas ao perder o foco.
- **Duplicação:** ao copiar um token na mesma cena, PV, PM, Defesa, RD e configurações básicas de visibilidade acompanham a duplicata se houver um mestre conectado. Iniciativa e percurso continuam independentes.
- **Tamanho, posição e voo:** altura física proporcional à grade, altitude em metros e símbolo de asa; colisão na ferramenta normal de seleção, considerando tamanho, altitude, camadas nativas e permissões de jogador/mestre.
- **Percurso:** distância informativa na lista da iniciativa, proporcional ao grid, sem bloqueio por orçamento de movimento; voltar à origem do turno zera o contador.
- **Auras:** alcance e aparência personalizados; DEF efetiva dinâmica; cura automática no início do turno do portador para todos os alvos válidos dentro do alcance, com opção de incluir o portador. O mestre pode definir a aliança independentemente da visibilidade dos atributos; a mesma aliança vale para auras e colisão.
- **Testes estendidos:** modo individual e opção coletiva para perigos complexos; marcações na iniciativa são contabilizadas na rodada seguinte.

## Publicação

Publique novos módulos e HTML versionados, execute a suíte de regressão e teste numa sala de laboratório antes de atualizar o manifest permanente. Mantenha os HTML estáveis compatíveis com versões previamente instaladas. Não altere o namespace de dados nem remova arquivos históricos ainda usados por instalações antigas. Versões de teste não devem ser habilitadas junto com a versão estável.

### 1.4.6 — Encaixe na grade e deslocamento vertical

Em grade quadrada, a área de colisão de cada token combatente é alinhada às casas da cena. Tokens de dimensão par ficam centrados em um cruzamento; dimensões ímpares ficam centradas em uma casa. A regra usa a geometria da imagem, inclusive pivôs deslocados, e o snap nativo do Owlbear. O alinhamento ao carregar a cena preserva tokens travados e evita introduzir sobreposições. Movimentos posteriores são validados pela colisão antes de confirmar o encaixe. No contador de percurso, subida vertical custa o dobro e diagonal ascendente o triplo; descida vertical custa metade e diagonal descendente o custo normal (Tormenta20 Jogo do Ano, p. 238). O interruptor por token **Tracker de diagonal vertical** combina etapas horizontais e verticais enquanto está ligado. Ao desligar, o valor acumulado fica salvo e etapas futuras são independentes. Não há limite automático de deslocamento.

### 1.4.7 — Configuração rápida de tokens
Ao inserir uma nova imagem da camada Personagem ou Montaria, o autor recebe um assistente. Mestre: primeira etapa para ocultar (aplicado após a inserção, ao continuar) e declarar aliança, com inimigo como padrão. Mestre e jogador: segunda etapa com tamanho e atributos (PV/PM atuais e máximos, DEF/RD) e altitude ajustada à unidade da grade. Se só o máximo é preenchido, o valor atual recebe o máximo. Valores em branco não definem atributos. Pular mantém o já configurado. Os jogadores só podem configurar seus próprios tokens visíveis; a edição é validada pelo mestre líder, que precisa estar conectado. O assistente ignora itens existentes ao carregar a cena, cópias identificadas pelos marcadores de atributos e as demais camadas. Altura/tamanho que introduzem colisão são recusados. O Owlbear só notifica a extensão depois da inserção; ocultar no assistente não garante sigilo antes dessa notificação.

O manifest permanente agora usa index-stable.html e background-stable.html com assets JS versionados; não é utilizado redirecionamento. Instalações que ainda guardam o manifest de uma versão anterior podem exigir uma atualização ou reinstalação única para adotar as páginas permanentes. Os manifests de laboratório usam HTML versionados. Não rode as duas versões juntas.

### 1.4.8 — Percepção e Furtividade (candidata real de laboratório)

Os campos Percepção, Furtividade e Aliados veem ficam no menu nativo Atributos e no painel. Valores absolutos inteiros; zero é válido e Furtividade em branco desativa a regra. Um jogador vê seus próprios tokens não ocultos manualmente. Outros jogadores detectam se algum token elegível de sua propriedade tiver Percepção pelo menos igual, ou se a marcação Aliados veem permitir. O mestre enxerga tudo no mapa e alterna a iniciativa entre visão da criatura ativa e visão completa; não muda ordem, turno, testes, atributos efetivos ou colisões.

**Controle próprio durante furtividade:** o token compartilhado continua sendo o original (mesmo ID de iniciativa, dados, colisão e posição). O olho nativo é temporariamente controlado pela extensão e permanece desligado. A aparência é uma réplica local criada somente nos clientes elegíveis, sem copiar atributos privados, iniciativa ou metadados de terceiros. GM usa a opção **Ocultar manualmente** em Atributos para controlar ocultação independente nessa fase; jogadores não podem ocultar manualmente tokens. A ocultação manual impede que outros, inclusive o dono jogador, vejam o token; o GM ainda o vê. Limpar Furtividade restaura o olho manual salvo. O botão **Restaurar furtivos** em Configurações do mestre desativa a furtividade e restaura a visibilidade manual anterior de todos os originais/anexos gerenciados na cena, após confirmação. Use essa recuperação antes de desabilitar/remover a extensão. Se houver fechamento abrupto, originais intencionalmente permanecem ocultos até reativar a extensão e restaurar; nunca revele automaticamente sem confirmação da configuração.

As réplicas não entram no conjunto compartilhado, na iniciativa, nos testes, na cura ou na caixa de colisão. Seus IDs locais são resolvidos para o original nos menus da extensão. O movimento de uma réplica autorizada é validado pelo mestre líder em uma fila serial, incluindo propriedade, role, permissão nativa por camada, revisão/fingerprint, estado de ocultação, trava, tamanho, grade e colisão. Rejeição ou timeout restaura posição. O cliente envia apenas ID, posição proposta e checksum da geometria vigente; não envia atributos privados/imagens. Durante furtividade, o contador registra o segmento final autorizado (não o traço de curvas da réplica); tokens normais preservam o rastreador de percurso. Rotação, escala, cópia e exclusão nativas de uma réplica não são propagadas ao original; use o editor próprio de tamanho/voo ou desative a furtividade antes destas ações nativas. Anexos que desativam herança de visibilidade são ocultados temporariamente com snapshot do olho anterior. Indicadores de atributos, asa, auras da extensão e contorno de turno são anexados à réplica autorizada; auras mecânicas continuam usando os originais.

**Limites e testes:** esta é visibilidade da interface, não isolamento criptográfico. Owlbear mantém originais e metadata compartilhados; a API de broadcast só oferece destinos LOCAL/REMOTE/ALL, portanto outros clientes SDK podem inspecionar dados compartilhados e os pedidos de movimento. Não confie nisso para dados secretos. Não use o olho nativo de um token furtivo; uma mudança externa pode tornar a imagem visível até a reconciliação do mestre, e a configuração manual própria evita esse conflito. Outros complementos que leem os originais ocultos ou desenham efeitos locais têm regras próprias; não garantimos ocultação de seus indicadores. Apenas as auras/indicadores desta extensão foram integrados.

A sonda real 1.4.8 confirmou no GM de laboratório que a imagem local pode ser selecionada e arrastada e gera onChange; a máscara SkSL foi descartada. Guest cloud foi bloqueado por Cloudflare e não foi contornado. A versão integrada ainda precisa ser validada ao vivo com GM e jogador, especialmente no seletor automático, permissões de atualização, troca de observadores e restauração.

Não habilite esta candidata e a estável juntas. Instale exclusivamente manifest-lab148.json numa sala descartável e confira: (1) olho manual anterior ligado/desligado; (2) ativação, percepção igual, aliados e dono; (3) dois observadores e mudança de turno/visão completa; (4) barras/asa/auras/contorno e seleção sem duplicar iniciativa; (5) arraste, colisão rejeitada, permissão removida, método nativo de tamanho; (6) limpar campo, restaurar todos, recarregar, trocar cena e desconectar; (7) final sem proxies nem originais indevidamente ocultos, remover candidata. Preserve versão 1.4.7 até este teste e aprovação.

### Limpeza e validação
Os módulos históricos permanecem intocados. Campos reutilizados, índice por ID na iniciativa, caches por snapshot, caminho curto sem furtivos, reconciliação por diferenças e sem polling contínuo. Dependências ativas únicas JS/CSS/HTML: 1.4.7 = 28 arquivos, 274228 bytes brutos e 94022 gzip; 1.4.8 = 36 arquivos, 339104 bytes brutos e 116731 gzip. O ganho é em menos buscas/reconciliadores e isolamento das novas funções; o total cresce pela funcionalidade adicionada.
18 testes Node passaram: os 11 regressivos da 1.4.7, política/renderer e interface da furtividade atualizados, editores de proxy, runtime de visibilidade e réplica, relay e arraste de colisão, autoria de aura. Chromium headless local indisponível; o teste de entrada real dos editores executou em DOM/SDK simulados. A sonda real do GM foi testada e removida; guest permanece pendente.
