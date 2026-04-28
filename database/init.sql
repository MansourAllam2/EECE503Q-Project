CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin')) DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  image_url TEXT,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'confirmed',
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  shipping_address TEXT NOT NULL,
  invoice_status TEXT NOT NULL DEFAULT 'pending',
  invoice_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

INSERT INTO products (sku, name, description, category, price_cents, image_url, stock)
VALUES
('LAP-001', 'CloudBook Pro 14', 'Lightweight laptop for students, developers, and cloud engineers.', 'Laptops', 129900, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8', 15),
('PHN-001', 'Nimbus Phone X', 'Fast smartphone with strong battery life and secure authentication.', 'Phones', 89900, 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9', 25),
('ACC-001', 'SecureKey USB-C', 'Hardware security key for modern authentication flows.', 'Accessories', 4900, 'https://images.unsplash.com/photo-1616574291614-4c30bcdbe1b1', 100),
('AUD-001', 'EchoPods Wireless', 'Wireless earbuds for calls, music, and travel.', 'Audio', 14900, 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1', 40),
('MON-001', 'UltraView 27 Monitor', '27-inch high resolution display for productivity and gaming.', 'Monitors', 32900, 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf', 20),
('BAG-001', 'TravelTech Backpack', 'Water-resistant backpack with laptop compartment and cable organizer.', 'Accessories', 7900, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62', 50)
ON CONFLICT (sku) DO NOTHING;
