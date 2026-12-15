# VORKSY — Development Backup, Restore & Migration Rollback Strategy

## 1. Development Backup & Restore (Local Docker PostgreSQL 16)

All backup/restore commands use the controlled owner/migration role (`vorksy_migrator`) and never commit dump files containing user data to Git.

### Create Compressed Logical Backup
```bash
docker compose exec -T postgres pg_dump \
  -U vorksy_migrator \
  -d vorksy_db \
  --format=custom \
  --no-owner \
  --no-privileges \
  > vorksy_dev_backup_$(date +%Y%m%d_%H%M%S).dump
```

### Restore into Clean Disposable Database
```bash
docker compose exec -T postgres createdb -U vorksy_migrator -E UTF8 vorksy_db_restore
docker compose exec -T postgres pg_restore \
  -U vorksy_migrator \
  -d vorksy_db_restore \
  --clean --if-exists --no-owner --no-privileges \
  < vorksy_dev_backup_YYYYMMDD_HHMMSS.dump
```

After restoring into a fresh database, reapply role grants/verification checks (`alembic check` and `pytest tests/test_database_security.py`).

## 2. Neon Cloud Branching & Point-in-Time Restore (PITR)

- **Isolated Test Branch:** `testing` (`br-curly-cake-bigxgl6b`) is branched from `main` (`br-billowing-sea-bip5413k`) for destructive/rollback migration drills.
- **Pre-Migration Snapshot:** Before running migrations against `main`, create a temporary Neon branch or snapshot (`history_retention_seconds = 21600` configured on project `purple-smoke-90502570`).

## 3. Alembic Migration Rollback Protocol

1. **Test on disposable `testing` target first:**
   ```bash
   alembic -x target=testing downgrade 0001
   alembic -x target=testing upgrade head
   alembic -x target=testing check
   ```
2. **Never run destructive `downgrade` against production (`main`)** once live user data exists without taking a verified snapshot and executing a forward-fix migration plan instead.
