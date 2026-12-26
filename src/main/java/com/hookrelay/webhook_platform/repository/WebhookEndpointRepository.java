package com.hookrelay.webhook_platform.repository;

import com.hookrelay.webhook_platform.entity.EndpointStatus;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WebhookEndpointRepository extends JpaRepository<WebhookEndpoint, UUID> {

    List<WebhookEndpoint> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<WebhookEndpoint> findByIdAndUserId(UUID id, UUID userId);

    @Query("""
            SELECT e FROM WebhookEndpoint e
            JOIN EndpointSubscription s ON s.endpointId = e.id
            WHERE e.userId = :userId
              AND e.status = :status
              AND s.eventType = :eventType
            """)
    List<WebhookEndpoint> findMatchingEndpoints(
            @Param("userId") UUID userId,
            @Param("status") EndpointStatus status,
            @Param("eventType") String eventType
    );

}