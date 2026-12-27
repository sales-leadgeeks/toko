-- Test data for the real-API E2E run (scripts/ci/real-api-e2e.sh). Local and CI databases only.
-- psql variables: owner_email (a user that is already registered).

UPDATE users SET roles = ARRAY['admin'] WHERE email = :'owner_email';

INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
SELECT tenants.id, users.id, 'OWNER', 'ACTIVE'
FROM tenants, users
WHERE tenants.slug = 'default' AND users.email = :'owner_email'
ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = 'OWNER', status = 'ACTIVE';

INSERT INTO vouchers (tenant_id, code, value, kind, percent_bps, min_spend, valid_to, per_user_limit)
SELECT tenants.id, seed.code, seed.value, seed.kind::discount_kind, seed.percent_bps, seed.min_spend,
       seed.valid_to::timestamptz, 1000
FROM tenants,
     (VALUES
        ('E2E10', 0, 'percent', 1000, 0, NULL),
        ('E2EMIN', 5000, 'fixed_amount', NULL, 1000000000000, NULL),
        ('E2EOLD', 5000, 'fixed_amount', NULL, 0, '2020-01-01T00:00:00Z')
     ) AS seed (code, value, kind, percent_bps, min_spend, valid_to)
WHERE tenants.slug = 'default'
ON CONFLICT (tenant_id, code) DO NOTHING;
