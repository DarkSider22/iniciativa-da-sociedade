# Iniciativa Castelo Celeste

Extensão de iniciativa para Owlbear Rodeo em português brasileiro.

## Instalação — link permanente

No perfil do Owlbear Rodeo, adicione a extensão usando este endereço e habilite-a na sala:

```text
https://darksider22.github.io/iniciativa-da-sociedade/manifest.json
```

Selecione os tokens no mapa e use a opção contextual da Iniciativa Castelo Celeste ou o botão de seleção no painel. Jogadores podem cadastrar e editar os próprios tokens; o mestre controla as rodadas e os turnos. O indicador destaca o contorno do token ativo quando sua transparência pode ser lida. A extensão não publica imagens de personagens nem envia dados a um servidor próprio.

A versão estável usa sempre o mesmo endereço do manifest e as mesmas páginas de entrada (`index-stable.html` e `background-stable.html`). Essas páginas carregam diretamente os arquivos JavaScript e CSS versionados, que mudam a cada atualização. Depois de uma publicação, recarregue a sala; caso o navegador ou a CDN ainda sirvam a versão antiga, aguarde alguns minutos e recarregue novamente. O Owlbear pode manter em cache o número da versão exibido, mesmo quando o código atualizado já foi carregado. Quem instalou uma versão de teste ou uma versão estável anterior à adoção dessas páginas precisa reinstalar uma única vez pelo link permanente. Não mantenha duas versões ativas na mesma sala.


### Atributos de combate

Use **Atributos** no painel para registrar PV, PM e Defesa dos tokens. Os valores atuais podem exceder o máximo; as barras exibem o valor atual/máximo. O mestre pode controlar a visibilidade dos valores (trava privada por padrão para os atributos). Para o marcador de morte do Castelo Celeste, o token perde a cor quando PV atual é inferior a −10 (máximo até 20) ou a menos metade do PV máximo arredondada para baixo (máximo acima de 20); a igualdade com o limite não ativa o estado. A cura que retorna o token acima do limite restaura a cor. O turno e a entrada de iniciativa não são removidos automaticamente. A dessaturação usa a silhueta disponível; em imagens animadas, usa a máscara do primeiro quadro.

## Publicação de novas versões

1. Gere o build, execute os testes e publique os novos bundles e HTML com nomes únicos/versionados, preservando os arquivos de versões anteriores.
2. Publique um manifest de teste com a versão incrementada e os caminhos dos novos arquivos (por exemplo, `manifest-v109.json`). Verifique se todos os arquivos estão disponíveis via HTTPS e valide a extensão em uma sala de teste.
3. Só após aprovação, copie o conteúdo dos HTML de teste para as duas páginas de entrada estáveis (`index-stable.html` e `background-stable.html`), com os novos bundles já disponíveis no host. Atualize o número da versão no `manifest.json`, mas mantenha os endereços de entrada estáveis e o mesmo namespace de metadados para preservar os dados existentes. Assim, as instalações não dependem de uma nova leitura do manifest para carregar o código atualizado.
4. Mantenha os arquivos e manifests anteriores disponíveis: salas antigas podem ainda carregá-los e permitem retornar a uma versão anterior, quando necessário.

### Perigos complexos coletivos (1.3.1)

Ative **Perigo complexo** no painel de iniciativa. O mestre marca um sucesso por participante na lista; quando o último turno avança para a próxima rodada, a soma coletiva recebe os sucessos marcados e as caixas são desmarcadas automaticamente. O mestre pode ajustar o total com +/− ou zerá-lo. O interruptor desativa e limpa as marcações pendentes sem apagar o total já obtido. Os contadores individuais de versões anteriores permanecem armazenados para compatibilidade, mas seus marcadores não são mais exibidos.

O editor de tamanho e voo usa campos compactos, opções avançadas recolhíveis e o botão **Ampliar** para abrir a janela de duas colunas. Tokens voando exibem uma asa e sua altitude em metros; o marcador desaparece ao voltar ao solo.

### Auras automatizadas (1.4.0)
No editor de auras, o mestre configura bônus de Defesa e cura no início do turno. O maior bônus ativo é aplicado sem alterar a Defesa base. A cura respeita o máximo de PV e preserva PV temporários acima do limite.

### Modo combate (1.4.1)
O mestre pode ligar e desligar o Modo combate no painel de iniciativa. Desligado, o deslocamento não consome o orçamento por turno. Ligado, o limite de movimento calculado pela grade se aplica. A colisão permanece independente e o movimento inválido é corrigido após soltar o token.


### Colisão durante o arraste (1.4.2)
Na barra de ferramentas lateral, selecione **Mover com colisão · Castelo Celeste** (ícone de cubo). Arraste um token para mover até o limite da colisão ou do deslocamento disponível. O modo respeita as camadas nativas, categorias, voo e passagem permitida. Soltar em espaço ocupado mantém uma posição válida. O modo de seleção padrão permanece com validação após soltar, como proteção. A ferramenta não cria paredes nem altera a neblina. A colisão em arraste opera com um token por vez.


### Atualização 1.4.3
O seletor e a ferramenta de movimento nativos ativam automaticamente o modo de colisão. Os modos originais de seleção continuam disponíveis pela barra superior quando for necessário editar ou mover múltiplos objetos. Os atributos salvam ao clicar fora do campo ou usar Enter, incluindo ajustes relativos. Perigos complexos usam contadores individuais por padrão; o interruptor Coletivo mantém um total separado. Auras consideram a área ocupada dos alvos, não apenas seu centro, e podem afetar o portador e todos os outros alvos elegíveis simultaneamente.

Os controles continuam no menu contextual nativo com rótulos compactos, respeitando a largura de iframe definida pelo Owlbear.
