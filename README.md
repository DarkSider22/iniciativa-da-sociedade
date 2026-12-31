# Iniciativa Castelo Celeste

Extensão de iniciativa para Owlbear Rodeo em português brasileiro.

## Instalação — link permanente

No perfil do Owlbear Rodeo, adicione a extensão usando este endereço e habilite-a na sala:

```text
https://darksider22.github.io/iniciativa-da-sociedade/manifest.json
```

Selecione os tokens no mapa e use a opção contextual da Iniciativa Castelo Celeste ou o botão de seleção no painel. Jogadores podem cadastrar e editar os próprios tokens; o mestre controla as rodadas e os turnos. Quando o personagem ativo reduz sua iniciativa e cai na ordem, o próximo assume o turno; se alguém aumenta a iniciativa e ultrapassa o personagem ativo, assume seu turno. A rodada é preservada. O indicador destaca o contorno do token ativo quando sua transparência pode ser lida. A extensão não publica imagens de personagens nem envia dados a um servidor próprio.

A versão estável usa sempre o mesmo endereço. Após uma atualização, pode ser necessário recarregar a sala para o Owlbear obter o manifest mais recente. Se uma versão de teste foi instalada por um endereço versionado, substitua-a uma única vez pelo link permanente. Não mantenha duas versões ativas na mesma sala.

## Publicação de novas versões

1. Gere o build, execute os testes e publique os novos bundles e HTML com nomes únicos/versionados, preservando os arquivos de versões anteriores.
2. Publique um manifest de teste com a versão incrementada e os caminhos dos novos arquivos (por exemplo, `manifest-v109.json`). Verifique se todos os arquivos estão disponíveis via HTTPS e valide a extensão em uma sala de teste.
3. Só após aprovação, copie esse manifest validado para `manifest.json`, sem alterar a URL permanente. Mantenha o mesmo namespace de metadados para preservar os dados existentes.
4. Mantenha os arquivos e manifests anteriores disponíveis: salas antigas podem ainda carregá-los e permitem retornar a uma versão anterior, quando necessário.
