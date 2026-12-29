# URBARYS v0.2 — Build Your World

City builder isométrico, instalável como PWA e jogável sem backend.

## Executar

```bash
python3 -m http.server 5173 --bind 127.0.0.1
```

Abra http://127.0.0.1:5173 na própria máquina. Para acesso externo, configure HTTPS e controle de acesso antes de publicar.

## Novidades v0.2

- Ruas visivelmente conectadas conforme os vizinhos.
- Construções com volumetria e fachadas aprimoradas.
- Vegetação decorativa determinística em terrenos vazios.
- Zoom focal com mouse, botões e gesto de pinça em tela touch.
- Mesma chave de armazenamento de v0.1: progresso local preservado.
- Cache de service worker versionado para atualizar o PWA.

## Testes básicos

- Construir ruas adjacentes nas quatro direções; validar continuidade.
- Construir casa, comércio, prédio, parque; verificar orçamento.
- Arrastar câmera, zoom em diferentes posições e pinça no celular.
- Atualizar a página e confirmar persistência de dia, dinheiro e mapa.
- Abrir sem conexão após primeira instalação.

Sem dependências externas. `index.html`, `sw.js`, `manifest.webmanifest` e ícones formam o aplicativo.
