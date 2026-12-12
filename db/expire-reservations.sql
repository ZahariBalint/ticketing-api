BEGIN;

SELECT pg_advisory_xact_lock(id)
FROM ticket_types
ORDER BY id;

WITH expired AS (
    UPDATE reservations
    SET status = 'EXPIRED'
    WHERE status = 'PENDING' AND expires_at <= CURRENT_TIMESTAMP
    RETURNING ticket_type_id, quantity
),
expired_by_ticket AS (
    SELECT ticket_type_id, SUM(quantity)::INT AS quantity
    FROM expired
    GROUP BY ticket_type_id
),
released AS (
    UPDATE ticket_types AS ticket
    SET available_quantity = LEAST(ticket.total_quantity, ticket.available_quantity + expired_by_ticket.quantity)
    FROM expired_by_ticket
    WHERE ticket.id = expired_by_ticket.ticket_type_id
    RETURNING ticket.id
),
completed_events AS (
    UPDATE events
    SET status = 'COMPLETED'
    WHERE status = 'PUBLISHED' AND end_time <= CURRENT_TIMESTAMP
    RETURNING id
)
SELECT
    (SELECT COUNT(*) FROM expired) AS expired_reservations,
    (SELECT COUNT(*) FROM released) AS updated_ticket_types,
    (SELECT COUNT(*) FROM completed_events) AS completed_events;

COMMIT;
