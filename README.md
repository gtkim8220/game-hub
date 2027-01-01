# 게임 모음

내가 만든 게임을 한 화면에서 골라 하는 사이트입니다. 주소: http://localhost:3333 (같은 와이파이에서는 `http://<컴퓨터 주소>:3333`)

- 맥에 로그인하면 저절로 켜지고, 꺼지면 다시 켜집니다(`~/Library/LaunchAgents/com.gtkim.game-hub.plist`). 게임도 모두 계속 켜 둡니다(`KEEP=1`). 전원이 꽂혀 있으면 잠들지 않습니다.
- 자동 켜기 그만두기: `launchctl bootout gui/$(id -u)/com.gtkim.game-hub` 를 하고 plist 파일을 지웁니다.
- 다시 켜기: `launchctl kickstart -k gui/$(id -u)/com.gtkim.game-hub`
- 옆 폴더(`../*`)에 `package.json`, `server.js`, `public/index.html`이 모두 있으면 게임으로 보고 자동으로 목록에 넣습니다.
- 게임을 누르면 꺼져 있던 게임도 켜고 연결합니다. 포트는 게임의 `docker-compose.yml` 번호를 쓰고, 없거나 겹치면 3400번부터 줍니다(`ports.json`).
- 표지 그림: `public/covers/<폴더 이름>.jpg`. 없으면 게임 아이콘이나 이름이 나옵니다.
- 소개 글: `blurbs.json`에 적으면 그 글을, 없으면 게임 페이지의 설명을 씁니다.

## 도커로 켜기

이 이미지에는 모음 사이트와 표지만 들어 있고, 게임은 들어 있지 않습니다. 게임 폴더들이 모여 있는 곳을 `/games`에 연결해야 목록에 나옵니다.

```bash
docker compose up -d
```

- 이 폴더를 게임 폴더들 옆에 두면 그대로 됩니다. 다른 곳이면 `GAMES=/게임/폴더 docker compose up -d`.
- 게임은 누를 때 켜집니다. 모두 계속 켜 두려면 `KEEP=1`을 더합니다.
- 게임마다 쓰는 번호도 밖으로 열어야 해서 `docker-compose.yml`에 번호 범위가 적혀 있습니다. 맥에서 이미 모음을 켜 두었다면 번호가 겹치므로 둘 중 하나만 켭니다.
