# ShopCloud Phase 2 App

A runnable **ShopCloud e-commerce application** aligned with the Phase 1 architecture:

- Public customer services: `catalog`, `cart`, `checkout`, `auth`
- Private/internal service: `admin`
- Async invoicing: checkout publishes an event; invoice worker generates a PDF and marks the order invoice as sent
- Data layer: PostgreSQL for orders, users, products, inventory; Redis for session-aware carts and invoice queue
- Container-ready microservices designed to map to EKS Deployments behind Public/Internal ALBs

> For the real AWS architecture, Cognito, SQS, Lambda, S3, SES, Secrets Manager, KMS, and SSM replace or support the local equivalents used in this demo. This code is intentionally structured so those replacements are straightforward.

---

## 1. Quick start

### Requirements

- Docker Desktop
- Docker Compose

### Run locally

```bash
cp .env.example .env

docker compose up --build
```

Open:

- Customer app: `http://localhost:8080`
- Admin app: `http://localhost:8080/admin.html`

Default admin user:

```text
Email: admin@shopcloud.local
Password: Admin123!
```

---

## 2. Demo flow

### Customer flow

1. Register or log in.
2. Browse products.
3. Add products to cart.
4. Checkout.
5. Checkout service validates inventory, creates the order, clears the cart, and publishes an invoice event.
6. Invoice worker generates a PDF invoice and updates the order invoice status.

### Admin flow

1. Log in with the admin account.
2. Open the admin panel.
3. View products, update stock, create products, and view orders.

---

## 3. Microservices

| Service | Local URL through gateway | Internal port | Purpose |
|---|---:|---:|---|
| Web | `/` | 3000 | Customer/admin frontend |
| Auth | `/api/auth` | 3004 | Register, login, JWT validation, admin seed |
| Catalog | `/api/catalog` | 3001 | Public product browsing/search |
| Cart | `/api/cart` | 3002 | Redis-backed shopping cart |
| Checkout | `/api/checkout` | 3003 | Inventory validation, order creation, async invoice event |
| Admin | `/api/admin` | 3005 | Admin-only product/inventory/order management |
| Invoice worker | N/A | worker | PDF invoice generation and simulated email sending |

---

## 4. Architecture mapping to professor's design

| Required architecture component | This app implementation |
|---|---|
| EKS microservices | Each service is containerized and can become one EKS Deployment |
| Public ALB | Local Nginx gateway routes public APIs; in AWS this maps to Public ALB ingress |
| Internal ALB for admin | Admin service is separated under `/api/admin`; in AWS expose it only through Internal ALB + VPN |
| Cognito | Local JWT auth simulates Cognito-issued tokens; service boundaries are ready for Cognito JWT verification |
| Secrets Manager / SSM / KMS | Local `.env`; in AWS inject secrets through Secrets Manager/SSM and encrypt with KMS |
| ECR | Dockerfile creates one reusable image; CI/CD can push service images to ECR |
| RDS PostgreSQL | Local PostgreSQL container with schema equivalent to RDS PostgreSQL |
| ElastiCache Redis | Local Redis container for cart persistence and queue simulation |
| SQS | Redis stream `invoice-events` simulates async invoice queue locally |
| Lambda invoice generator | `invoice-worker` simulates the Lambda PDF generation step |
| S3 invoices | Local mounted `./invoices` directory simulates invoice object storage |
| SES | Worker logs simulated email sending |

---

## 5. Useful commands

```bash
# Start everything

docker compose up --build

# Stop everything

docker compose down

# Stop and delete database/redis volumes

docker compose down -v

# View logs for one service

docker compose logs -f checkout

docker compose logs -f invoice-worker
```

---

## 6. API examples

### Register

```bash
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Mansour","email":"mansour@example.com","password":"Password123!"}'
```

### Login

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"mansour@example.com","password":"Password123!"}'
```

Copy the returned token, then:

### Add to cart

```bash
curl -X POST http://localhost:8080/api/cart/items \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"productId":"PRODUCT_ID","quantity":1}'
```

### Checkout

```bash
curl -X POST http://localhost:8080/api/checkout \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"shippingAddress":"Beirut, Lebanon"}'
```

---

## 7. Suggested AWS deployment notes

For AWS/EKS deployment:

- Put `web`, `catalog`, `cart`, `checkout`, and `auth` behind a **public ALB ingress**.
- Put `admin` behind an **internal ALB ingress** reachable only through **AWS Client VPN**.
- Use **Amazon RDS PostgreSQL Multi-AZ** instead of local PostgreSQL.
- Use **Amazon ElastiCache Redis Multi-AZ** instead of local Redis.
- Use **Amazon SQS** instead of the Redis stream.
- Deploy `invoice-worker` either as a Lambda function triggered by SQS or as a Kubernetes worker Deployment using KEDA.
- Store secrets in **Secrets Manager** or **SSM Parameter Store**, encrypted by **KMS**.
- Push images to **ECR** from GitHub Actions.
