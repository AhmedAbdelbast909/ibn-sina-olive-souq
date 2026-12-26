# n8n integration

n8n is an optional client of AutoVerse. The store engine stays in the backend and SQLite database.

n8n عميل اختياري. المتجر نفسه شغال من الـ backend وقاعدة البيانات، مش من n8n.

## Setup

1. Set `N8N_API_KEY` in `.env`.
2. Build the node: `cd n8n-nodes-autoverse && npm install && npm run build`.
3. Point n8n at the package, or use HTTP Request nodes against `/api/v1`.
4. Credentials: Base URL + API key. Requests send `Authorization: Bearer <N8N_API_KEY>`.

If `N8N_API_KEY` is missing, `/api/v1` fails closed with `503`.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Credential test |
| GET/POST | `/api/v1/products` | List / create |
| GET/PATCH | `/api/v1/products/:id` | Read / update |
| POST | `/api/v1/products/:id/archive` | Soft-delete |
| GET | `/api/v1/orders` | List, optional `status` |
| GET/PATCH | `/api/v1/orders/:number` | Read / update status |
| GET | `/api/v1/inventory` | Stock |
| PATCH | `/api/v1/inventory/:variantId` | Set stock |
| GET | `/api/v1/summary` | Sales vs collected COD |

Order status updates never mark cash collected unless `status` is `paid`, and collection still requires delivery.

تحديث حالة الطلب مش معناه إن الفلوس اتحصّلت. التحصيل يتم فقط بعد التسليم.

## Polling example

A schedule workflow can `GET /api/v1/orders?status=pending` every few minutes. See `docs/n8n-sample-workflow.json`.
