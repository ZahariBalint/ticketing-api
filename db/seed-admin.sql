CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO users (user_email, auth_secret, full_name, role)
VALUES (
    'admin@ticketing.local',
    crypt('admin', gen_salt('bf', 12)),
    'Local Admin',
    'ROLE_ADMIN'
)
ON CONFLICT (user_email) DO NOTHING;
