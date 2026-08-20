# PG Baxi — 免费 PG 游戏平台源码

**Vue3 前端 + Node 后端**，SUPER X 风格首页，H5/PC 双端，完全免费可商用改造。

## 一键启动

双击 **`start.bat`**，或手动：

```cmd
cd pg_baxi\backend
npm.cmd install
npm.cmd run init
npm.cmd start
```

```cmd
cd pg_baxi
npm.cmd install
npm.cmd run dev
```

- 前端：http://localhost:5180
- 后端：http://localhost:8080/api
- 账号：`demo` / `123456`

## 项目结构

```
pg_baxi/
├── start.bat           # 一键启动
├── src/                # Vue3 前端
├── public/images/games/  # 游戏封面（可选）
└── backend/
    ├── server.mjs      # Express API
    ├── data/           # JSON 数据库
    └── scripts/init-data.mjs
```

## 功能

| 模块 | 说明 |
|------|------|
| 首页 | SUPER X 风格：Banner、厂商 Tab、6 列游戏 |
| 登录/注册 | JWT Token 认证 |
| 钱包 | PIX 充值/提现、交易记录 |
| 游戏 | 列表、搜索、iframe 启动 |
| 活动 | 优惠领取 |
| 底部导航 | 电子/真人/捕鱼/MINI/体育 |

## 对接真实 PG API（C）

`.env` 配置：

```
VITE_USE_MOCK=false
VITE_API_BASE=/api
```

后端 `server.mjs` 中 `/api/games/launch` 替换为真实 PG Soft API 即可。

### API 文档

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录 |
| POST | /api/auth/register | 注册 |
| GET | /api/user/profile | 用户信息 |
| GET | /api/providers/list | 厂商列表 |
| GET | /api/games/list?provider=pg | 游戏列表 |
| POST | /api/games/launch | 启动游戏 |
| GET | /api/wallet/balance | 余额 |
| POST | /api/wallet/deposit | 充值 |
| POST | /api/wallet/withdraw | 提现 |
| GET | /api/wallet/history | 交易记录 |
| GET | /api/banners/list | Banner |
| GET | /api/promotions/list | 活动 |

## 添加游戏封面

把图片放到 `public/images/games/`，文件名 = 游戏 id：

```
public/images/games/fortune-tiger.jpg
public/images/games/mahjong-ways2.jpg
```

没有图片时自动显示渐变色占位。

## 技术栈

- 前端：Vue 3 + Vite + Pinia + Vue Router + i18n
- 后端：Express + bcryptjs + JSON 文件存储
