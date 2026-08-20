# 宝塔服务器部署（121.43.26.214）

## 1. 上传代码

将 `pg_baxi` 整个目录上传到服务器，例如 `/www/wwwroot/pg_baxi`。

## 2. 配置 backend/.env

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=pg_baxi
MYSQL_PASSWORD=你的数据库密码
MYSQL_DATABASE=pg_baxi

GAME_API_ENABLED=true
GAME_API_BASE=https://ap.xh-api.com
GAME_API_SN=qsnjt001
GAME_API_SECRET=你的密钥
GAME_API_CURRENCY=BRL
GAME_API_CODE=PG

PAYMENT_ADDRESS=你的USDT地址
BRL_PER_USDT=5.5
ADMIN_KEY=pg-baxi-admin
```

## 3. IP 白名单

星汇后台已添加服务器 IP：`121.43.26.214`

## 4. 安装依赖并初始化

```bash
cd /www/wwwroot/pg_baxi/backend
npm install
npm run init
npm run sync:games
```

同步游戏可选指定厂商：

```bash
node scripts/sync-games.mjs PG
node scripts/sync-games.mjs PG JDB WG DB
```

## 5. 启动后端

```bash
npm start
# 或用 pm2
pm2 start server.mjs --name pg-baxi-api
pm2 save
```

## 6. 前端构建

```bash
cd /www/wwwroot/pg_baxi
npm install
npm run build
```

方式 A（推荐，仅暴露 8080）：后端自动托管 `dist/`（见 `frontendStatic.mjs`）

```bash
cd /www/wwwroot/pg_baxi
npm run build
cd backend && npm start
# 访问 http://服务器IP:8080/ 即为网站，/api 为接口
```

方式 B：Nginx 反代

- `/` → 前端 `dist/`
- `/api` → `http://127.0.0.1:8080/api`

## 7. 验证

```bash
curl http://127.0.0.1:8080/api/health
```

登录网站 → 钱包转入游戏 → 点击 PG 游戏启动。
