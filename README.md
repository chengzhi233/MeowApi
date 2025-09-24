# MeowApi

MeowApi 是一个轻量级 Node.js API 服务，包含图片随机跳转、汇率转换、Minecraft 服务器 ping 等实用接口。
## 安装与启动

```bash
git clone https://github.com/chengzhi233/MeowApi.git
cd MeowApi
npm install
npm start
```
## 主要接口
    随机图片
    汇率转换
    Hello World
    Minecraft 服务器 Ping
    未来添加更多实用API
用户可以在routes中自行编写接口，项目启动时自动添加到api列表
## 目录结构

```
MeowApi/
├── routes/           # 路由接口
├── public/           # 静态资源
├── services/         # 服务模块
├── api.yml           # api文档
├── config.yml        # 项目配置文件
├── package.json
└── README.md
```

## 许可证

MIT
