# URBARYS — Build Your World

Protótipo de city builder isométrico e PWA offline-first, desenvolvido em HTML, Canvas e JavaScript puro, sem backend e sem dependências de instalação.

## Rodar localmente

```bash
cd /mnt/ows-data/urbarys
python3 -m http.server 5173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5173`. Se estiver acessando um servidor remoto via SSH, use um túnel SSH, por exemplo `ssh -L 5173:127.0.0.1:5173 usuario@servidor`, em outro terminal no notebook. Não exponha a porta publicamente sem necessidade.

## Recursos da versão 0.1

- Mapa isométrico 22×22 com zoom e arrastar.
- Ruas, casas, prédios, comércio, parques, demolição e inspeção.
- População, felicidade, orçamento e ciclos de dias.
- Salvamento no `localStorage` do dispositivo; nenhum dado armazenado no servidor.
- Manifest e service worker para instalação PWA e cache offline após a primeira visita bem-sucedida.
- Compatibilidade de leitura com saves antigos de `cidade-viva-v1` na mesma origem do navegador.

## Limitações

Ainda não possui missões, progresso por níveis, simulação de tráfego, contas, multiplayer, sincronização entre dispositivos ou gráficos 3D realistas. PWA instalável no celular exige HTTPS; `localhost` funciona como ambiente seguro no desenvolvimento.

## Git

```bash
git status --short
git add README.md .gitignore index.html manifest.webmanifest sw.js icon.svg icon-192.png icon-512.png
git commit -m "feat: iniciar URBARYS PWA city builder"
git push -u origin main
```

Não execute `git init` dentro de uma pasta já clonada nem sobrescreva arquivos existentes sem revisão. Não suba secrets, saves pessoais ou dados privados.
