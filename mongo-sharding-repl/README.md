# Задание 3. Шардирование и репликация MongoDB

[К оглавлению проекта](../README.md#задания) · [Схемы в draw.io](../task-diagrams.drawio)

Стенд соответствует вкладке «2. Шардирование и репликация». Приложение подключается к `mongos:27017`, который использует
сервер конфигурации `configSrv:27019` (`configRS`). У каждого шарда три узла `mongod` на порту `27018`:

| Набор реплик | Сервисы                            |
|--------------|------------------------------------|
| `shard1RS`   | `shard1-1`, `shard1-2`, `shard1-3` |
| `shard2RS`   | `shard2-1`, `shard2-2`, `shard2-3` |

После инициализации в каждом наборе один primary и два secondary. При отказе primary два оставшихся узла могут выбрать
новый.

## Запуск и инициализация

Из корня репозитория выполните:

```shell
cd mongo-sharding-repl
docker compose up -d
docker compose exec -T configSrv mongosh --nodb --quiet --file /dev/stdin < scripts/mongo-init.js
```

Скрипт выполняет следующие шаги:

1. Инициализирует одноузловой `configRS` и два трёхузловых набора реплик: `shard1RS` и `shard2RS`. Дожидается, пока все
   участники перейдут в состояния `PRIMARY` или `SECONDARY`.
2. Регистрирует оба шарда через `mongos` и шардирует `somedb.helloDoc` по хешированному `_id`.
3. Добавляет 1000 демонстрационных документов. Повторный запуск скрипта не дублирует данные.

## Проверка

```shell
docker compose ps
curl -fsS http://localhost:8080/
curl -fsS http://localhost:8080/helloDoc/count
```

В ответе `/` поле `mongo_topology_type` равно `Sharded`, а `shards` содержит адреса узлов обоих шардов. В
`collections.helloDoc` поле `documents_count` показывает общее число документов, а `documents_by_shard` — количество на
каждом шарде. На свежем стенде сумма равна 1000. В `shard_replica_counts` указано количество настроенных узлов в каждом
шарде: `3` (включая primary).

Чтобы проверить текущие роли участников, выполните:

```shell
for shard in shard1-1 shard2-1; do
  docker compose exec -T "$shard" mongosh --quiet --port 27018 \
    --eval 'printjson(rs.status().members.map(({name, stateStr}) => ({name, stateStr})))'
done
```

Документация API: [http://localhost:8080/docs](http://localhost:8080/docs).
