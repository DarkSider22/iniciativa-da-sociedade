# Iniciativa Castelo Celeste — 1.0 oficial

Versão técnica 1.4.13. Veja o [histórico público 0.x → 1.0](CHANGELOG-1.0.md).

Extensão de Owlbear Rodeo em português, criada para reunir ferramentas da mesa em um painel integrado.

## Instalação e atualização

Adicione **uma única vez** pelo endereço permanente:

https://darksider22.github.io/iniciativa-da-sociedade/manifest.json

Habilite a extensão na sala. Não instale os manifests de laboratório nem acrescente parâmetros de versão ao link permanente: o Owlbear pode interpretar endereços diferentes como extensões diferentes. Atualizações preservam o endereço, o namespace dos metadados e os dados existentes.

O manifest permanente aponta para duas páginas estáveis, que carregam módulos versionados exclusivos. O GitHub Pages pode servir o manifest/páginas estáveis em cache por alguns minutos (até aproximadamente 10 minutos); depois recarregue a sala. Não é necessário reinstalar a cada versão. O provedor não permite controlar o TTL HTTP desses arquivos diretamente.

## Ferramentas

- **Iniciativa:** cadastro de tokens, ordem, rodada, turno, retratos e brilho de contorno do ativo. Jogadores podem alterar o brilho de seus próprios tokens.
- **Atributos:** PV/PM atuais e máximos, Defesa e RD, barras empilhadas, números centralizados, visibilidade por perfil e morte visual. Valores atuais podem exceder o máximo; curas automáticas não aumentam PV acima do máximo. Nos campos, +20 soma, -10 subtrai, =-10 define negativo; número sem sinal define e vazio remove. Alterações são salvas ao perder o foco.
- **Duplicação:** ao copiar um token na mesma cena, PV, PM, Defesa, RD e configurações básicas de visibilidade acompanham a duplicata se houver um mestre conectado. Iniciativa e percurso continuam independentes.
- **Tamanho, posição e voo:** altura física proporcional à grade, altitude em metros e símbolo de asa; colisão no modo Movimento nativo, considerando tamanho, altitude, camadas nativas e permissões de jogador/mestre.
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

### 1.0 oficial (técnica 1.4.13)

Furtividade/percepção com controle do mestre, dono, aliados e observadores; ocultação manual independente. Iniciativa completa para o mestre, filtrada conforme visibilidade para jogadores. Cadastro rápido com nome nativo opcional, furtividade e enxame, ocultação temporária para o mestre; o Owlbear só notifica após a inserção, então não se garante ausência de um quadro inicial. Tamanho escolhido altera a imagem física e retorna ao modo automático; paridade da grade respeitada. Enxames ignoram colisão; diferenças de três categorias permitem compartilhar a casa (regra de mesa). Movimento ativa a colisão sem acrescentar ferramenta no laço de seleção; proxies furtivos têm validação de colisão ao soltar. Nome da iniciativa acompanha o rótulo nativo do token, com fallback para o arquivo. Testes automatizados e QA do mestre em laboratório concluídos; a validação integral de dois clientes jogadores na versão final ainda não foi realizada.
