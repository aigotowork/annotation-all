# Docker 部署指南

Annotation All 控制中心采用多阶段构建的单容器运行，生产镜像仅包含 Node.js 24 运行时与构建后的前端静态产物（不含 `node_modules` 与开发依赖），SQLite 数据保存在持久化 Docker Volume 中。

容器默认使用 `host` 网络模式，便于同机 OpenCode 引擎直连回调，并直接监听局域网地址。

## 1. 启动与验证

在服务器同步或克隆仓库后，在仓库根目录执行：

```sh
docker compose up -d --build
docker compose ps
```

将 `<LAN_IP>` 替换为宿主机局域网 IP（例如 `192.168.10.4`），验证服务与自托管指南可达：

```sh
curl -fsS http://<LAN_IP>:4400/api/v1/agent/guides
docker compose exec annotation-all node bin/annotation-all.mjs doctor --url http://<LAN_IP>:4400
```

控制中心访问地址：`http://<LAN_IP>:4400/library/`。

## 2. 数据持久化、热备份与恢复

`docker-compose.yml` 声明了命名卷 `annotation-data`（实际卷名通常为 `<compose项目名>_annotation-data`）。查看实际卷名：

```sh
docker volume ls --format '{{.Name}}' | grep annotation-data
```

### 在线热备份（推荐）

使用 SQLite Backup API 导出一致性数据库快照（写入期间安全，不直接拷贝 WAL 中的裸文件）：

```sh
BACKUP_DIR="$HOME/annotation-all-backups"
mkdir -p "$BACKUP_DIR"
docker exec annotation-all node bin/annotation-all.mjs backup --db /data/annotation-all.sqlite --out /data/backup-latest.sqlite
docker cp annotation-all:/data/backup-latest.sqlite "$BACKUP_DIR/annotation-all-$(date +%Y%m%d-%H%M%S).sqlite"
docker exec annotation-all rm -f /data/backup-latest.sqlite
```

### 恢复与演练

恢复前先停止容器，将备份文件写回数据卷并重启：

```sh
docker compose down
VOLUME=$(docker volume ls --format '{{.Name}}' | grep annotation-data | head -n 1)
docker run --rm -v "$VOLUME:/data" -v "$BACKUP_DIR:/backup:ro" alpine \
  sh -c 'rm -f /data/annotation-all.sqlite* && cp /backup/<备份文件名>.sqlite /data/annotation-all.sqlite'
docker compose up -d
```

## 3. 升级与回滚

1. **升级前**先完成一次热备份。
2. 拉取新代码并重建容器：
   ```sh
   docker compose up -d --build
   docker compose logs --tail=100 annotation-all
   ```
3. **回滚**：切回上一稳定 Git 提交并重新执行 `docker compose up -d --build`。仅当旧版本无法读取新数据结构时才恢复数据库备份，并保留故障库副本用于排查。

## 4. OpenCode 配对与局域网边界

- 在控制中心 **应用与路由** 中配对同机或局域网内的 OpenCode 引擎。容器使用 `host` 网络时，同机运行的 OpenCode 监听 `127.0.0.1` 亦可直连；跨机提交页面与 OpenCode 回调地址统一使用 `http://<LAN_IP>:4400`。
- `doctor` 在容器内执行时，仅存在于远程 OpenCode 主机上的工作目录会识别为「由远程 OpenCode 主机管理」，不会误报缺失。
- **安全边界**：本部署面向可信局域网，不提供独立登录认证，切勿将 `4400` 端口暴露到公网或不可信网络。
