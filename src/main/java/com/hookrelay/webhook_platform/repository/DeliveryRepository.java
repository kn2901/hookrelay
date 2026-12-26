package com.hookrelay.webhook_platform.repository;

import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.entity.DeliveryStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DeliveryRepository extends JpaRepository<Delivery, UUID> {

    List<Delivery> findAllByEventId(UUID eventId);

    List<Delivery> findAllByEventIdIn(Collection<UUID> eventIds);

    @Query(value = """
            SELECT * FROM deliveries
            WHERE status IN ('PENDING', 'RETRYING')
              AND next_retry_at <= NOW()
            ORDER BY next_retry_at ASC
            LIMIT :batchSize
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<Delivery> findDueDeliveriesForUpdate(@Param("batchSize") int batchSize);

    @Modifying
    @Query(value = """
            UPDATE deliveries
            SET status = 'RETRYING',
                locked_at = NULL,
                next_retry_at = NOW(),
                updated_at = NOW()
            WHERE status = 'IN_PROGRESS'
              AND locked_at < :staleThreshold
            """, nativeQuery = true)
    int resetStuckDeliveries(@Param("staleThreshold") Instant staleThreshold);

    @Query("""
            SELECT d FROM Delivery d
            JOIN WebhookEndpoint e ON e.id = d.endpointId
            WHERE e.userId = :userId
            ORDER BY d.createdAt DESC
            """)
    List<Delivery> findAllByUserId(@Param("userId") UUID userId);

    @Query("""
            SELECT d FROM Delivery d
            JOIN WebhookEndpoint e ON e.id = d.endpointId
            WHERE e.userId = :userId
              AND d.status = :status
            ORDER BY d.createdAt DESC
            """)
    List<Delivery> findAllByUserIdAndStatus(
            @Param("userId") UUID userId,
            @Param("status") DeliveryStatus status
    );

    @Query("""
            SELECT d FROM Delivery d
            JOIN WebhookEndpoint e ON e.id = d.endpointId
            WHERE d.id = :deliveryId
              AND e.userId = :userId
            """)
    Optional<Delivery> findByIdAndUserId(
            @Param("deliveryId") UUID deliveryId,
            @Param("userId") UUID userId
    );

    List<Delivery> findAllByEndpointIdAndStatus(UUID endpointId, DeliveryStatus status);
}