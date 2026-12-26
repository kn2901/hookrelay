package com.hookrelay.webhook_platform.dto.response;

import java.time.Instant;
import java.util.UUID;

public record EventResponse(
        UUID id,
        String idempotencyKey,
        String eventType,
        String payload,
        int deliveriesQueued,
        Instant createdAt
) {}