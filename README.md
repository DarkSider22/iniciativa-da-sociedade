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
