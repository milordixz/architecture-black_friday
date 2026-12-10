# Задание 4. Шардирование, репликация и кеширование

[К оглавлению проекта](../README.md#задания) · [Схемы в draw.io](../task-diagrams.drawio)

Стенд соответствует вкладке «3. Шардирование, репликация и кеш». API работает с MongoDB через `mongos:27017` и кеширует
ответы `GET /<collection_name>/users` в Redis на 60 секунд. При промахе API читает данные из MongoDB и сохраняет ответ в
кеше.

`mongos` использует сервер конфигурации `configSrv:27019` (`configRS`). У каждого шарда три узла `mongod` на порту
`27018`:

| Набор реплик | Сервисы                            |
|--------------|------------------------------------|
| `shard1RS`   | `shard1-1`, `shard1-2`, `shard1-3` |
| `shard2RS`   | `shard2-1`, `shard2-2`, `shard2-3` |

После инициализации в каждом наборе один primary и два secondary. При отказе primary два оставшихся узла могут выбрать
новый.

## Запуск и инициализация

Из корня репозитория выполните:

```shell
cd sharding-repl-cache
docker compose up -d
docker compose exec -T configSrv mongosh --nodb --quiet --file /dev/stdin < scripts/mongo-init.js
```
Скрипт выполняет следующие шаги:

1. Инициализирует одноузловой `configRS` и два трёхузловых набора реплик: `shard1RS` и `shard2RS`. Дожидается, пока все
   участники перейдут в состояния `PRIMARY` или `SECONDARY`.
2. Регистрирует оба шарда через `mongos` и шардирует `somedb.helloDoc` по хешированному `_id`.
3. Добавляет 1000 демонстрационных документов. Повторный запуск скрипта не дублирует данные.

## Проверка MongoDB и кеша

```shell
docker compose ps
curl -fsS http://localhost:8080/
curl -fsS http://localhost:8080/helloDoc/count
```

В ответе `/` поле `mongo_topology_type` равно `Sharded`, а `cache_enabled` — `true`. В `collections.helloDoc` поле
`documents_count` показывает общее число документов, а `documents_by_shard` — количество на каждом шарде. На свежем
стенде сумма равна 1000. В `shard_replica_counts` указано количество узлов в каждом шарде: `3` (включая primary).

На свежем стенде или после истечения TTL выполните несколько одинаковых запросов подряд:

```shell
for request in 1 2 3; do
  curl -fsS -o /dev/null -w "Запрос $request: %{time_total} с\n" \
    http://localhost:8080/helloDoc/users
done
docker compose exec -T redis redis-cli INFO stats | grep -E '^keyspace_(hits|misses):'
```

Первый запрос заполняет кеш. Второй и последующие запросы до истечения TTL должны выполняться быстрее 0,1 секунды; при
попаданиях в кеш счётчик `keyspace_hits` растёт.

Документация API: [http://localhost:8080/docs](http://localhost:8080/docs).
