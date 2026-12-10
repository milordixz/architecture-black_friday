# «Мобильный мир»: подготовка к чёрной пятнице

Учебный проект: от одного экземпляра `pymongo-api` с MongoDB до архитектуры с шардированием, репликацией, Redis,
балансировкой API и CDN.

[Итоговая архитектура](#задание-6-cdn) · [Все схемы в draw.io](task-diagrams.drawio) · [Исходный стенд](#исходный-стенд)

## Быстрый запуск

Стенд [`sharding-repl-cache`](sharding-repl-cache/README.md) поднимает API, два шарда MongoDB по три узла и Redis. Для
Docker Compose нужны минимум 2 CPU и 4 ГБ ОЗУ.

Из корня репозитория:

```shell
cd sharding-repl-cache
docker compose up -d
docker compose exec -T configSrv mongosh --nodb --quiet --file /dev/stdin < scripts/mongo-init.js
docker compose ps
```

- [Главная страница API](http://localhost:8080/) показывает число документов по шардам, количество узлов и состояние
  кеша.
- [`/helloDoc/count`](http://localhost:8080/helloDoc/count) возвращает общее число документов: 1000 после инициализации
  свежего стенда.
- [Swagger](http://localhost:8080/docs) описывает доступные эндпоинты. Замер кеширования есть
  в [README задания 4](sharding-repl-cache/README.md#проверка-mongodb-и-кеша).

Для остановки выполните `docker compose down` из `sharding-repl-cache`. Данные MongoDB сохранятся в томах.

## Задания

| Задание              | Что сделано                                         | Документация                                                                    |
|----------------------|-----------------------------------------------------|---------------------------------------------------------------------------------|
| 1. Планирование      | Три варианта схемы развития MongoDB и кеша          | [Планирование](#задание-1-планирование)                                         |
| 2. Шардирование      | Два шарда за маршрутизатором `mongos`               | [README `mongo-sharding`](mongo-sharding/README.md)                             |
| 3. Репликация        | Три узла в каждом шарде                             | [README `mongo-sharding-repl`](mongo-sharding-repl/README.md)                   |
| 4. Кеширование       | Redis для ответов `GET /helloDoc/users`             | [README `sharding-repl-cache`](sharding-repl-cache/README.md)                   |
| 5. Service Discovery | Traefik, каталог Consul и несколько экземпляров API | [Service Discovery и балансировка](#задание-5-service-discovery-и-балансировка) |
| 6. CDN               | Региональные узлы CDN и общий источник статики      | [Итоговая архитектура](#задание-6-cdn)                                          |

## Задание 1. Планирование

Первые три варианта в [`task-diagrams.drawio`](task-diagrams.drawio) показывают изменения по этапам:

1. Шардирование: `mongos` направляет запросы к двум шардам, между которыми распределяется `somedb.helloDoc` по ключу
   `{ _id: "hashed" }`. На этом этапе каждый шард — одноузловой набор реплик.
2. Репликация: в каждом шарде один primary и два secondary. Пунктир внутри шарда показывает поток данных при репликации.
   Роли на схеме приведены до переключения: при отказе primary оставшиеся узлы могут выбрать новый.
3. Кеширование: API отдаёт ответ `GET /helloDoc/users` из Redis. При промахе читает данные через `mongos` и сохраняет
   ответ в кеше на 60 секунд.

## Задание 5. Service Discovery и балансировка

Каждый экземпляр `pymongo-api` регистрирует свой адрес в HashiCorp Consul. Consul проверяет доступность через
`GET /openapi.json`. Traefik получает актуальные адреса из Consul Catalog и распределяет запросы между экземплярами,
прошедшими проверку. Оба экземпляра используют общий Redis и обращаются к MongoDB через `mongos`.

Посмотреть в [`task-diagrams.drawio`](task-diagrams.drawio) вкладка "4. Service Discovery и балансировкаа"

## Задание 6. CDN

CDN относятся к проектной архитектуре на схеме. Посмотреть в [`task-diagrams.drawio`](task-diagrams.drawio) вкладка "5.
CDN — итоговая архитектура"

## Исходный стенд

В [каталоге `origin`](origin/) лежит исходный Compose-проект с одним экземпляром API и одной MongoDB.
