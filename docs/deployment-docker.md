# Docker 部署

Annotation All 控制中心以单容器运行，SQLite 数据保存在 Docker volume。容器使用 host network，便于同机 OpenCode（默认 `127.0.0.1:49374`）回调，并直接监听局域网地址。

## 启动

在服务器上克隆或同步项目到 `~/works/annotation-all/app` 后，从该目录运行：

```sh
docker compose up -d --build
docker compose ps
curl -fsS http://192.168.10.9:4400/api/v1/agent/guides
```

控制中心地址：`http://192.168.10.9:4400/library/`。

## 数据、备份与恢复

Compose 声明卷名为 `annotation-data`；Docker 实际卷名通常是 `<Compose项目名>_annotation-data`。当前部署卷名是 `app_annotation-data`。查看实际名称：

```sh
docker volume ls --format '{{.Name}}' | grep annotation-data
```

在线热备份 SQLite 时，先通过 SQLite Backup API 导出一致性数据库，再打包；不要直接复制仍在写入的数据库主文件：

```sh
VOLUME=app_annotation-data
BACKUP_DIR="$HOME/annotation-all-backups"
mkdir -p "$BACKUP_DIR"
docker exec annotation-all node --input-type=module -e '
  import { DatabaseSync } from "node:sqlite";
  const source = new DatabaseSync("/data/annotation-all.sqlite", { readOnly: true });
  await source.backup(process.argv[1]);
  source.close();
' "$BACKUP_DIR/annotation-all.sqlite"
docker run --rm -v "$VOLUME:/data:ro" -v "$BACKUP_DIR:/backup" alpine \
  tar czf /backup/annotation-all-data.tgz -C /data .
```

The archive includes SQLite WAL/SHM files and binaries stored alongside the database. The standalone SQLite backup is consistent while writes continue. For an exact volume restore, stop the application first:

```sh
docker compose down
docker run --rm -v app_annotation-data:/data -v "$BACKUP_DIR:/backup:ro" alpine \
  sh -c 'find /data -mindepth 1 -maxdepth 1 -exec rm -rf {} + && tar xzf /backup/annotation-all-data.tgz -C /data'
docker compose up -d
```

Test a restore without touching production by creating a disposable volume, extracting the archive there, and checking `annotation-all.sqlite` before restoring:

```sh
docker volume create annotation-all-restore-check
docker run --rm -v annotation-all-restore-check:/restore -v "$BACKUP_DIR:/backup:ro" alpine \
  sh -c 'tar xzf /backup/annotation-all-data.tgz -C /restore && test -s /restore/annotation-all.sqlite'
```

## Upgrade and rollback

Deploy updates from the project directory:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 annotation-all
```

Before upgrade, keep a verified database backup. Roll back the application image by rebuilding or restoring the previous source revision, then recreate the container. Restore the database archive only when the previous version cannot read the migrated schema; preserve the failed database copy for diagnosis.

## OpenCode

在控制中心「应用与路由」中配对 `192.168.10.9` 上的 OpenCode。由于 Annotation All 使用 host network，OpenCode 监听本机 `127.0.0.1:49374` 时仍可被容器访问；提交页面和 OpenCode 回调地址使用 `http://192.168.10.9:4400`。

## 运行检查

```sh
docker compose exec annotation-all node bin/annotation-all.mjs doctor --url http://192.168.10.9:4400
```

`doctor` runs inside Annotation All's host and container namespaces. A binding whose directory exists only on the remote OpenCode host is reported as remotely managed, not missing.

该部署默认面向可信局域网，不提供独立登录层。不要将 4400 端口暴露到不可信网络。
