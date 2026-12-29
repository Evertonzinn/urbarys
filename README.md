# URBARYS v0.7 — Produção, armazém e mercado

Jogo PWA offline-first, sem backend. Os dados da cidade permanecem no localStorage, chave `urbarys-save-v1`.

## O que mudou na v0.7
- Nova categoria **Produção** na barra de construção.
- **Fábrica** (900 moedas) e **Oficina de produção** (750 moedas), ambas exigem rua adjacente.
- **8 produtos**: madeira, metal, tijolos, plástico, tábuas, ferramentas, concreto e móveis.
- Fábricas produzem os 4 recursos primários; oficinas fabricam 4 itens usando insumos do estoque.
- Filas de produção persistentes: até 3 produtos por instalação; tempos em segundos baseados em relógio real, inclusive com aplicativo fechado.
- Coleta manual de produtos prontos, capacidade total de 100 unidades no armazém.
- Mercado NPC local com compra e venda por preços fixos. Não há multiplayer ou mercado online.
- As fábricas e oficinas têm custo diário de manutenção.
- Primeira migração do save concede 4 madeiras, 3 metais e 3 tijolos; mantém mapa, caixa, dias e redes urbanas.
- Demolir uma instalação cancela sua fila de produção sem devolver insumos.
- No modo **Inspecionar**, clique numa fábrica ou oficina para abrir sua fila.

## Rodar / atualizar
```bash
cd /mnt/ows-data/urbarys
git pull --ff-only origin main
python3 -m http.server 5173 --bind 127.0.0.1
```
Abra http://127.0.0.1:5173 no Debian, atualize com Ctrl+Shift+R. Para PWA instalado, feche e reabra se necessário.

## Homologação
1. Antes de atualizar, faça backup opcional do save: nas ferramentas do navegador, Local Storage, chave `urbarys-save-v1`.
2. Confirme que a cidade anterior (ruas, edifícios, caixa, dia) permaneceu.
3. Construa uma fábrica junto a uma rua e abra **📦 Produção**.
4. Produza madeira; aguarde a conclusão e colete no armazém.
5. Construa uma oficina, fabrique tábuas com 2 madeiras.
6. Faça operações de compra/venda no mercado, confira o caixa e o estoque.
7. Coloque 3 itens na fila e verifique que um quarto é recusado.
8. Atualize a página durante uma produção e confira que o tempo e a fila persistem.
9. Teste armazém cheio, saldo insuficiente e demolição de instalação com fila.
10. No celular, valide menu Produção, painel modal, rolagem e coleta.

## Limites desta etapa
- Evolução de residências por materiais e reclamações de cidadãos são fases posteriores, ainda não implementadas.
- Produtos não são consumidos automaticamente pela cidade; o usuário controla produção, coleta e comércio.
- A simulação não é sincronizada entre dispositivos. Não limpe dados do navegador sem exportar o save.
