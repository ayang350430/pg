# 入口与服务器

## 当前生产（全栈在香港）

- 香港全栈：`130.94.32.122`（Node + MySQL 8.0 + Nginx）
- 站点路径：`/www/wwwroot/pg/pg`
- 域名：`https://pginssollweb.cc/`、`https://webpgsole.cc/`（同站，强制 HTTPS）
- DNS A 记录应指向：`130.94.32.122`（`@` / `www`）

## 东京（原机，可作备份）

- `198.13.52.27` 仍保留旧部署；确认香港稳定后再停东京服务。

## 注意

- `GAME_LAUNCH_IP` 在香港应留空。
- 星汇游戏 API 白名单需加上 `130.94.32.122`。
- 香港约 2GB 内存，已配置 2G swap + MySQL lean。

## 访问加速（已做，直连香港）

- Nginx：gzip、静态直出、长缓存；公开 GET API `proxy_cache`（约 60s，登录/钱包/进游不缓存）。
- 内核：BBR + TCP Fast Open + `tcp_slow_start_after_idle=0`（利于高延迟跨境）。
- 业务：`games/list` 内存缓存 30s + `Cache-Control`。
- 脚本：`backend/scripts/_optimize_hk_direct.py`、`_optimize_hk_nginx.py`。
- DNS 若仍指向东京，建议 A 记录切到 `130.94.32.122`（仍可不接国内反代）。
