package com.hookrelay.webhook_platform.dto.response;

import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID userId,
        String email,
        String apiKey,
        Instant createdAt
) {}
