package com.hookrelay.webhook_platform.dto.response;

import com.hookrelay.webhook_platform.entity.UserRole;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID userId,
        String email,
        UserRole role,
        String apiKey,
        Instant createdAt
) {}