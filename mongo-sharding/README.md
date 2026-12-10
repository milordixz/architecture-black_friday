# Задание 2. Шардирование MongoDB

[К оглавлению проекта](../README.md#задания) · [Схемы в draw.io](../task-diagrams.drawio)

Стенд соответствует вкладке «1. Шардирование». Приложение подключается к `mongos:27017`, который использует сервер
конфигурации `configSrv:27019` (`configRS`). Данные хранятся на двух шардах: `shard1-1:27018` (`shard1RS`) и
`shard2-1:27018` (`shard2RS`). В каждом наборе реплик на этом этапе один узел.

## Запуск и инициализация

Из корня репозитория выполните:

```shell
cd mongo-sharding
docker compose up -d
docker compose exec -T configSrv mongosh --nodb --quiet --file /dev/stdin < scripts/mongo-init.js
```

Скрипт настраивает одноузловые наборы реплик и ждёт избрания primary, регистрирует оба шарда через `mongos`, шардирует
`somedb.helloDoc` по хешированному `_id` и добавляет 1000 демонстрационных документов. Повторный запуск скрипта не
дублирует данные.

## Проверка

```shell
docker compose ps
curl -fsS http://localhost:8080/
curl -fsS http://localhost:8080/helloDoc/count
```

В ответе `/` поле `mongo_topology_type` равно `Sharded`, а `shards` содержит оба шарда. В `collections.helloDoc` поле
`documents_count` содержит общее число документов, а `documents_by_shard` — количество на каждом шарде. На свежем стенде
оба шарда содержат документы, сумма равна 1000. Эндпоинт `/helloDoc/count` показывает общее количество отдельно.

Документация API: [http://localhost:8080/docs](http://localhost:8080/docs).
