-- =====================================================================
-- FlexiLedger OMS — Relational Database Schema (PostgreSQL 15+ / MySQL 8+)
-- Target: Complete Multi-Business Order, Payment & Audit Platform
-- Includes: Printing Press Config-Driven JSON Schema & Immutable Audit Log
-- =====================================================================

-- Note: This DDL uses PostgreSQL dialect (Cloud SQL standard).
-- For MySQL 8+, replace:
--   UUID           -> CHAR(36)
--   JSONB          -> JSON
--   TIMESTAMPTZ    -> DATETIME(6)
--   NUMERIC(12, 2) -> DECIMAL(12, 2)
--   gen_random_uuid() -> (UUID())

-- 1. Businesses (Config-Driven Engine)
CREATE TABLE businesses (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name              VARCHAR(120) NOT NULL,
    business_type     VARCHAR(40) NOT NULL CHECK (
                        business_type IN (
                          'printing_press', 'retail_wholesale',
                          'pharmacy_medical', 'food_catering',
                          'custom_services', 'fashion_boutique'
                        )
                      ),
    description       TEXT,
    tagline           VARCHAR(160),
    logo_url          TEXT,
    address           VARCHAR(300),
    phone             VARCHAR(60),
    email             VARCHAR(160),
    tax_reg_no        VARCHAR(80),
    order_prefix      VARCHAR(16) NOT NULL UNIQUE,
    currency          VARCHAR(8) NOT NULL DEFAULT 'BDT',
    currency_symbol   VARCHAR(8) NOT NULL DEFAULT '৳',
    custom_fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    workflow_stages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    terminal_stages_json JSONB NOT NULL DEFAULT '["Delivered","Cancelled"]'::jsonb,
    pricing_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_by        UUID,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Roles & Granular Permissions
CREATE TABLE roles_permissions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_key          VARCHAR(40) NOT NULL UNIQUE CHECK (
                        role_key IN (
                          'super_admin', 'order_sales',
                          'designer_operator', 'accountant', 'auditor'
                        )
                      ),
    label             VARCHAR(80) NOT NULL,
    description       VARCHAR(300),
    can_create_order      BOOLEAN NOT NULL DEFAULT FALSE,
    can_edit_customer     BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_all_orders   BOOLEAN NOT NULL DEFAULT FALSE,
    can_update_proof      BOOLEAN NOT NULL DEFAULT FALSE,
    can_advance_workflow  BOOLEAN NOT NULL DEFAULT FALSE,
    can_record_payment    BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_financials   BOOLEAN NOT NULL DEFAULT FALSE,
    can_manage_team       BOOLEAN NOT NULL DEFAULT FALSE,
    can_manage_businesses BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_audit        BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Users (Authentication & RBAC)
CREATE TABLE users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id           UUID NOT NULL REFERENCES roles_permissions(id),
    display_name      VARCHAR(120) NOT NULL,
    email             VARCHAR(160) NOT NULL UNIQUE,
    phone             VARCHAR(40),
    password_hash     TEXT NOT NULL, -- Argon2id / bcrypt / scrypt hash
    department        VARCHAR(80),
    assigned_business_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Catalog Items
CREATE TABLE items (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
    name              VARCHAR(140) NOT NULL,
    category          VARCHAR(80) NOT NULL,
    unit              VARCHAR(40) NOT NULL DEFAULT 'pcs',
    unit_price        NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    description       TEXT,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_items_business_id ON items(business_id);

-- 5. Orders (Core Ledger + Printing Press Job Ticket)
CREATE TABLE orders (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
    order_code        VARCHAR(40) NOT NULL UNIQUE, -- e.g. #ORD-2026-1001
    job_title         VARCHAR(160) NOT NULL,
    customer_name     VARCHAR(120) NOT NULL,
    customer_phone    VARCHAR(40),
    customer_address  TEXT,
    -- Dynamic JSON schema fields (Printing Press specs, etc.)
    custom_fields_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Printing Press cost breakdown: design, plate_setup, print_material, finishing, delivery, discount
    cost_breakdown_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    total_amount      NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    paid_amount       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    due_amount        NUMERIC(12, 2) GENERATED ALWAYS AS (GREATEST(total_amount - paid_amount, 0)) STORED,
    payment_status    VARCHAR(16) NOT NULL DEFAULT 'unpaid' CHECK (
                        payment_status IN ('unpaid', 'partial', 'paid')
                      ),
    workflow_stage    VARCHAR(60) NOT NULL DEFAULT 'Pending',
    proof_status      VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
                        proof_status IN ('pending', 'approved', 'revision_needed', 'not_applicable')
                      ),
    design_file_url   VARCHAR(500),
    estimated_delivery_date DATE,
    assigned_to_user_id UUID REFERENCES users(id),
    notes             TEXT,
    delete_requested  BOOLEAN NOT NULL DEFAULT FALSE,
    created_by        UUID NOT NULL REFERENCES users(id),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_orders_business_stage ON orders(business_id, workflow_stage);
CREATE INDEX idx_orders_payment_status ON orders(business_id, payment_status);
CREATE INDEX idx_orders_assigned_to ON orders(assigned_to_user_id);

-- 6. Order Line Items
CREATE TABLE order_items (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id          UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    item_id           UUID REFERENCES items(id) ON DELETE SET NULL,
    item_name         VARCHAR(160) NOT NULL,
    quantity          NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
    unit_price        NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    subtotal          NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);

-- 7. Payments (Multi-Installment Ledger)
CREATE TABLE payments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id          UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
    amount            NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    payment_kind      VARCHAR(20) NOT NULL DEFAULT 'installment' CHECK (
                        payment_kind IN ('advance', 'installment', 'full')
                      ),
    method            VARCHAR(24) NOT NULL CHECK (
                        method IN ('cash', 'bkash', 'nagad', 'bank_transfer')
                      ),
    transaction_id    VARCHAR(100),
    received_by       UUID NOT NULL REFERENCES users(id),
    note              TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payments_order_id ON payments(order_id);
CREATE INDEX idx_payments_business_created ON payments(business_id, created_at DESC);

-- 8. Job Assignments (Employee Task Board)
CREATE TABLE job_assignments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
    order_id          UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    assignee_user_id  UUID NOT NULL REFERENCES users(id),
    stage             VARCHAR(60) NOT NULL,
    priority          VARCHAR(16) NOT NULL DEFAULT 'normal' CHECK (
                        priority IN ('normal', 'high', 'urgent')
                      ),
    due_date          DATE,
    status            VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (
                        status IN ('open', 'in_progress', 'completed')
                      ),
    notes             TEXT,
    created_by        UUID NOT NULL REFERENCES users(id),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_job_assignments_assignee ON job_assignments(assignee_user_id, status);

-- 9. Immutable Audit Trail Engine
CREATE TABLE audit_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
    user_id           UUID NOT NULL REFERENCES users(id),
    entity_type       VARCHAR(40) NOT NULL CHECK (
                        entity_type IN (
                          'business', 'order', 'payment',
                          'job_assignment', 'user_profile', 'role', 'catalog_item'
                        )
                      ),
    entity_id         UUID NOT NULL,
    action            VARCHAR(32) NOT NULL CHECK (
                        action IN (
                          'CREATE', 'UPDATE', 'PAYMENT_ADDED',
                          'STATUS_CHANGE', 'DELETE_REQUEST'
                        )
                      ),
    old_values_json   JSONB,
    new_values_json   JSONB,
    note              TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_business_time ON audit_logs(business_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- Enforce immutability at the database engine level (PostgreSQL)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TRIGGER trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- Automatic payment status recalculation trigger
CREATE OR REPLACE FUNCTION sync_order_payment_totals()
RETURNS TRIGGER AS $$
DECLARE
    v_total_paid NUMERIC(12, 2);
    v_order_total NUMERIC(12, 2);
    v_status VARCHAR(16);
BEGIN
    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid
    FROM payments WHERE order_id = NEW.order_id;

    SELECT total_amount INTO v_order_total
    FROM orders WHERE id = NEW.order_id;

    IF v_total_paid <= 0 THEN
        v_status := 'unpaid';
    ELSIF v_total_paid < v_order_total THEN
        v_status := 'partial';
    ELSE
        v_status := 'paid';
    END IF;

    UPDATE orders
    SET paid_amount = v_total_paid,
        payment_status = v_status,
        updated_at = NOW()
    WHERE id = NEW.order_id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_order_payment_totals
AFTER INSERT ON payments
FOR EACH ROW EXECUTE FUNCTION sync_order_payment_totals();
