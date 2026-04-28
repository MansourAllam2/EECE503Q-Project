# ShopCloud Phase 2 App — Improved Version

A runnable **ShopCloud e-commerce application** aligned with the EECE 503Q DevSecOps project architecture.

This version keeps the infrastructure simple enough for Docker, Terraform, Kubernetes, and CI/CD later, but makes the app feel more complete and defendable in a demo.

---

## 1. What improved in this version

### Customer storefront

- Cleaner storefront UI with a hero section that explains the public customer path.
- Product catalog with search, category filter, stock filter, and sorting.
- Better product cards with SKU, category, price, and stock labels.
- Redis-backed cart with quantity update, remove, clear, and checkout.
- Customer order history after checkout.

### Admin dashboard

- Private-admin-style UI that explains the Client VPN/Internal ALB idea.
- Operations dashboard with active products, orders, revenue, low stock, pending invoices, and 24-hour orders.
- Product creation from the admin panel.
- Inventory management: update stock and hide/show products.
- Low-stock watchlist.
- Order management: filter by status, view order details, and update status.

### Backend/API

- Added customer order history endpoints.
- Added catalog filtering/sorting support.
- Added richer category metadata.
- Added admin order status updates.
- Kept the same core microservice boundaries so DevOps work remains straightforward.

---

## 2. Quick start on Windows CMD

From inside the project folder:

```cmd
copy .env.example .env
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

### Important if you already ran the old version

If you want the new seed products and a clean database, run:

```cmd
docker compose down -v
copy .env.example .env
docker compose up --build
```

`docker compose down -v` deletes the local Docker database volume only. It does not delete the project files.

---

## 3. Ports

This version avoids common local conflicts:

| Service | Host port | Container port |
|---|---:|---:|
| Gateway | 8080 | 80 |
| PostgreSQL | 55432 | 5432 |
| Redis | 6380 | 6379 |

The app services still communicate internally using Docker service names, so changing host ports does not break the app.

---

## 4. Microservices

| Service | Local gateway route | Internal port | Purpose |
|---|---:|---:|---|
| Web | `/` | 3000 | Customer/admin frontend |
| Auth | `/api/auth` | 3004 | Register, login, JWT validation, admin seed |
| Catalog | `/api/catalog` | 3001 | Public product browsing/search/filtering |
| Cart | `/api/cart` | 3002 | Redis-backed shopping cart |
| Checkout | `/api/checkout` | 3003 | Inventory validation, order creation, customer order history, async invoice event |
| Admin | `/api/admin` | 3005 | Admin-only dashboard, inventory, orders, fulfillment status |
| Invoice worker | N/A | worker | PDF invoice generation and simulated email sending |

---

## 5. Architecture mapping to the professor's design

| Required architecture component | This local implementation |
|---|---|
| EKS microservices | Each service is containerized and can become an EKS Deployment |
| Public ALB | Local Nginx gateway routes public APIs; in AWS this maps to a public ALB ingress |
| Internal ALB for admin | Admin service is separated under `/api/admin`; in AWS expose it only through Internal ALB + Client VPN |
| Cognito | Local JWT auth simulates Cognito-issued tokens; service boundaries are ready for Cognito JWT verification |
| Secrets Manager / SSM / KMS | Local `.env`; in AWS inject secrets through Secrets Manager/SSM and encrypt with KMS |
| ECR | Dockerfile creates reusable images; CI/CD can push service images to ECR |
| RDS PostgreSQL | Local PostgreSQL container with schema equivalent to RDS PostgreSQL |
| ElastiCache Redis | Local Redis container for cart persistence and queue simulation |
| SQS | Redis stream `invoice-events` simulates async invoice events locally |
| Lambda invoice generator | `invoice-worker` simulates the Lambda PDF generation step |
| S3 invoices | Local mounted `./invoices` directory simulates invoice object storage |
| SES | Worker logs simulated email sending |

---

## 6. Demo flow

### Customer flow

1. Register or log in.
2. Search/filter products.
3. Add products to cart.
4. Update quantities.
5. Checkout.
6. Checkout service validates stock, creates the order, clears the cart, and publishes an invoice event.
7. Invoice worker generates the PDF invoice and marks invoice status as sent.
8. Customer can see order history.

### Admin flow

1. Log in using the default admin account.
2. View dashboard metrics.
3. Create new products.
4. Update stock.
5. Hide/show products from the public catalog.
6. View orders and update order status.
7. Monitor low-stock products.

---

## 7. Useful commands

```cmd
REM Start everything
docker compose up --build

REM Stop everything
docker compose down

REM Stop and reset database/redis volumes
docker compose down -v

REM View one service log
docker compose logs -f checkout
docker compose logs -f invoice-worker

REM Run smoke test after the app is up
docker compose exec web npm run smoke
```

---

## 8. Scope note

This version intentionally does **not** add heavy features like real payments, real AWS Cognito integration, real S3 uploads, or a complex frontend framework. Those would make the DevOps phases harder without improving the core assignment much.

The goal is a better-looking and more complete app while keeping the architecture clean:

- simple Docker Compose locally,
- easy container image build,
- straightforward EKS deployment,
- clear public/private service split,
- clear database/cache/queue responsibilities.
