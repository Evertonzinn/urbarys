# URBARYS v27 — World & Creator

City builder PWA com simulação em grade 32×32, zoneamento RCI, crescimento automático, serviços, produção, tráfego, incêndios e construção evolutiva. A versão v27 melhora a apresentação e o mundo 3D, preservando a chave de save `urbarys-save-v1`.

## O que está implementado

- **Terreno 3D orgânico de 192 unidades**: relevo determinístico, costa irregular, oceano, rio cênico e vegetação instanciada (sem alterar elevação/posição de lotes existentes).
- **Câmera em perspectiva**: pan com botão esquerdo, órbita com botão direito ou Shift + arrastar, zoom com roda.
- **Apresentação premium**: HUD, ferramentas, clima 3D selecionável, painel de camadas, modo foto (tecla P).
- **Camadas reais / estimadas**: energia e água/esgoto indicam alcance viário; trânsito destaca cruzamentos; raio-X oferece visualização esquemática. **Não** existem tubulações físicas nem rede de fibra simuladas.
- **Editor de cenários**: missões próprias, pontos 2D/3D e feedback.
- **Modo teste reversível**: mantém cópia de recuperação no navegador e restaura ao encerrar/recarregar.
- **Projeto JSON**: exportar, importar validando campos, e restaurar backup anterior à importação.
- **PWA cache v27**.

## Atualização no Debian

Confirme o caminho real do clone (neste servidor pode ser `/mnt/ows-data/urbarys`):

```bash
cd /mnt/ows-data/urbarys
git status
git fetch origin main
git pull --ff-only origin main
node scripts/test_world.mjs
node scripts/test_zoning.mjs
node scripts/test_traffic.mjs
node scripts/test_fire_rules.mjs
```

Se houver alterações locais, **não use** `git reset --hard`. Examine o `git status` antes de atualizar.

## Execução rápida (desenvolvimento)

```bash
python3 -m http.server 5173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5173`. **Neste modo**, o 3D ainda importa Three.js a partir do CDN; internet é necessária para a primeira carga.

## Build para distribuição sem CDN

No servidor com Node.js 22 e acesso ao registro npm:

```bash
npm install --ignore-scripts
npm run build
python3 -m http.server 5173 --bind 127.0.0.1 --directory dist
```

O build coloca Three.js e seu GLTFLoader em `dist/vendor` e converte as importações para arquivos locais, usando import map. Em produção, sirva somente `dist/` por HTTPS via Caddy/Cloudflare, sem expor a porta 5173 à internet. Não altere serviços de produção sem homologação.

O script não executa `down -v`, não recria banco, não altera segredos nem apaga os saves. Os assets locais são copiados para `dist/assets`; confira espaço disponível antes de compilar quando houver GLBs pesados.

## Homologação

1. Anote o commit original e preserve um backup do save (DevTools → Armazenamento → `urbarys-save-v1`).
2. Abra cidade existente e confirme caixa, população, construções, progresso, zonas e edifícios em obra.
3. Ative Visão 3D, orbite, aproxime e confira costa irregular, vegetação e rio fora dos lotes urbanos.
4. Mude camadas e clima; verifique que rede de fibra permanece indisponível (não inventar infraestrutura).
5. Teste pintura de zonas nas visões 2D e 3D e crescimento após dias de simulação.
6. Crie uma missão e um ponto no editor, inspecione o marcador em 2D/3D, inicie e encerre modo teste.
7. Exporte JSON, reimporte e teste a restauração da cidade anterior pelo botão Backup.
8. Compare performance em Firefox desktop/mobile. A compilação e os testes Node não substituem homologação visual WebGL.
9. Force atualização do PWA com Ctrl+Shift+R ou reabra o aplicativo instalado.

## Proteção e rollback

- Save principal: `urbarys-save-v1`.
- Backup automático antes de importar: `urbarys-city-preimport-backup-v1`.
- Backup recuperável de playtest: `urbarys-playtest-backup-v1`.
- Para retornar temporariamente à versão anterior do código, crie uma **branch local de recuperação** apontando para o commit v26 registrado antes da atualização; não faça reset destrutivo. Os dados persistidos no navegador não são apagados por um `git switch`.

## Limites técnicos

O mundo natural é visual e a área construível continua 32×32. Árvore/rio cênicos não afetam simulação hidrológica. Energia/água usam estimativa de alcance de vias, sem renderizar tubulações reais. Modos de teste e missões próprias são locais, sem serviço multiplayer. O protótipo do Gemini serviu como referência de UX, não foi copiado como motor.
