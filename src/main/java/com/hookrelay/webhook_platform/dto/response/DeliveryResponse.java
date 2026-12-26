package com.hookrelay.webhook_platform.dto.response;

import com.hookrelay.webhook_platform.entity.DeliveryStatus;

import java.time.Instant;
import java.util.UUID;

public record DeliveryResponse(
        UUID id,
        UUID eventId,
        String eventType,
        UUID endpointId,
        String endpointUrl,
        DeliveryStatus status,
        int attemptCount,
        int maxAttempts,
        Instant nextRetryAt,
        Instant createdAt,
        Instant updatedAt
) {}