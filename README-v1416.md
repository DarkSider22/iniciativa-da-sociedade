# Revisão 1.4.16 — regras automáticas
- Auras sustentadas: configure a opção Sustentada e o custo (1 PM por padrão). No início do turno do portador, antes da cura, cobra-se o custo de cada aura ativa; sem PM suficiente, ela é desativada. Auras antigas continuam gratuitas até edição.
- Portador que começa seu turno com PV <= 0 perde suas auras ativas antes de qualquer pulso; se curado antes do turno, pode sustentar normalmente. Cura não afeta mortos (PV <= -max(10, metade dos PV máximos arredondada para baixo)); vivos inconscientes podem ser curados.
- Furtividade: no turno de uma ameaça controlada pelo mestre, somente ela é o observador da visão do mestre. No turno de jogadores ou fora de combate, a visão do mestre volta a ser ampla. As outras conexões mantêm suas permissões.
- Percepção às cegas: opção por criatura e alcance em metros. Se ativa, ignora furtividade dentro da área medida usando a grade e a pegada de cada token, sem revelar alvos ocultos manualmente.
- A visão por turno filtra as réplicas locais, auras visuais e atributos. O Owlbear nativo pode manter o original oculto semitransparente para o mestre; a prévia de jogador do Owlbear deve ser validada para ocultação completa. O original e seus atributos não são substituídos nem removidos.
- Instale apenas em uma sala de laboratório, desativando a versão estável nessa sala. Não habilite duas versões juntas.
