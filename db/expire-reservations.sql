BEGIN;

SELECT pg_advisory_xact_lock(id)
FROM ticket_types
ORDER BY id;

WITH expired AS (
    UPDATE reservations
    SET status = 'EXPIRED'
    WHERE status = 'PENDING' AND expires_at <= CURRENT_TIMESTAMP
    RETURNING id, user_id, ticket_type_id, quantity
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
logged_expired AS (
    INSERT INTO decision_log
        (actor_id, action, entity_type, entity_id, outcome, details)
    SELECT NULL, 'reservation.expired', 'reservation', expired.id::TEXT, 'COMMITTED',
           jsonb_build_object('ticketTypeId', expired.ticket_type_id, 'userId', expired.user_id)
    FROM expired
    RETURNING id
),
expired_cache_invalidations AS (
    INSERT INTO cache_invalidation_outbox (event_id)
    SELECT DISTINCT ticket.event_id
    FROM expired
    JOIN ticket_types AS ticket ON ticket.id = expired.ticket_type_id
    RETURNING event_id
),
completed_events AS (
    UPDATE events
    SET status = 'COMPLETED'
    WHERE status = 'PUBLISHED' AND end_time <= CURRENT_TIMESTAMP
    RETURNING id
),
logged_completed_events AS (
    INSERT INTO decision_log
        (actor_id, action, entity_type, entity_id, outcome, details)
    SELECT NULL, 'event.completed', 'event', completed_events.id::TEXT, 'COMMITTED',
           jsonb_build_object('source', 'scheduled_worker')
    FROM completed_events
    RETURNING id
),
completed_cache_invalidations AS (
    INSERT INTO cache_invalidation_outbox (event_id)
    SELECT id FROM completed_events
    RETURNING event_id
)
SELECT
    (SELECT COUNT(*) FROM expired) AS expired_reservations,
    (SELECT COUNT(*) FROM released) AS updated_ticket_types,
    (SELECT COUNT(*) FROM logged_expired) AS logged_expirations,
    (SELECT COUNT(*) FROM expired_cache_invalidations) AS expired_event_caches,
    (SELECT COUNT(*) FROM completed_events) AS completed_events,
    (SELECT COUNT(*) FROM logged_completed_events) AS logged_completions,
    (SELECT COUNT(*) FROM completed_cache_invalidations) AS completed_event_caches;

COMMIT;
