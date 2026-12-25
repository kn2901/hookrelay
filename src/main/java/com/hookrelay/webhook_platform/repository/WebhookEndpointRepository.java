package com.hookrelay.webhook_platform.repository;

import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WebhookEndpointRepository extends JpaRepository<WebhookEndpoint, UUID> {

    List<WebhookEndpoint> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<WebhookEndpoint> findByIdAndUserId(UUID id, UUID userId);
}