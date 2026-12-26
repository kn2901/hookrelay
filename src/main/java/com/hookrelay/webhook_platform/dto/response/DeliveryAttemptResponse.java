package com.hookrelay.webhook_platform.dto.response;

import java.time.Instant;
import java.util.UUID;

public record DeliveryAttemptResponse(
        UUID id,
        int attemptNumber,
        Integer httpStatusCode,
        String responseBody,
        String errorMessage,
        long latencyMs,
        Instant attemptedAt
) {}