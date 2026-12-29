# URBARYS v0.6 — Ruas contínuas e interface mobile

City builder isométrico PWA, sem backend e sem dependências externas.

## Atualização v0.6
- Ruas construídas como segmentos contínuos, conectando centros de células adjacentes. Curvas, T e cruzamentos não dependem de sprites rotacionados.
- Asfalto, calçadas e sinalização são desenhados em camadas para diminuir emendas visíveis.
- Menu de construção com categorias: vias, moradias, comércio, serviços, lazer e ações.
- Barra inferior responsiva, áreas de toque e seleção clara da ferramenta ativa.
- Os sprites continuam sendo usados nos edifícios, serviços e vegetação.
- Nenhuma mudança no formato de salvamento ou simulação.

## Assets v0.5
- Os spritesheets originais são carregados de `assets/` e recortados pelo renderizador Canvas.
- Casas, torres, comércio, parques, centrais, árvores e ruas utilizam arte externa.
- Mantém fallback vetorial caso um PNG não esteja disponível.
- O PWA inclui os quatro spritesheets no cache offline.
- Os assets foram gerados por IA e precisam de refinamento editorial nas bordas e nas transições viárias.

## Melhorias visuais v0.4
- Edifícios com fachadas fechadas, telhado geométrico, janelas e portas acompanhando a perspectiva.
- Centrais de infraestrutura com silhuetas diferentes e sinalização proporcional.
- Fundação e sombra nos lotes para melhor percepção de profundidade.
- Cidade salva e simulação da v0.3 preservadas.

## Novidades v0.3
- Estradas desenhadas como malha conectada, com pontas, curvas, T e cruzamentos.
- Terreno renderizado antes das vias para evitar descontinuidade visual.
- Centrais elétricas, de abastecimento de água e de tratamento de esgoto.
- Serviços distribuídos por ruas contíguas; cada rede tem alcance e capacidade próprios.
- Moradias e comércios só operam com energia, água e esgoto.
- Indicadores de cobertura, alertas sobre construções e inspeção de necessidades.
- Custos diários de manutenção de cada infraestrutura.
- Migração que preserva o progresso na chave `urbarys-save-v1` e concede bônus único de 6.500 moedas.

## Instalação no Debian
```bash
cd /mnt/ows-data/urbarys
git pull --ff-only origin main
python3 -m http.server 5173 --bind 127.0.0.1
```

Use Ctrl+Shift+R no navegador após o pull. Se estiver aberto como PWA instalado, feche e reabra para atualização.

## Teste de aceitação
1. Construa ruas em linha, curvas, T e cruzamentos e observe a conexão.
2. Coloque uma central de cada serviço ao lado das ruas.
3. Conecte essas ruas às casas; confira os indicadores de energia, água e esgoto.
4. Demola uma rua que conecta a central; confirme a queda na cobertura.
5. Inspecione imóveis sem serviços.
6. Atualize a página e verifique se dinheiro, mapa e dias permanecem.

## Limitação explícita
A distribuição dos serviços usa a rede viária, não cabos nem tubulações individuais. O modelo de infraestrutura é propositalmente simplificado nesta versão. O estado da cidade é armazenado no navegador, não sincronizado entre dispositivos.
