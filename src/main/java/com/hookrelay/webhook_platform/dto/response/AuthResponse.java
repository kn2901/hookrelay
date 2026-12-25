package com.hookrelay.webhook_platform.dto.response;

import com.hookrelay.webhook_platform.entity.UserRole;
import java.util.UUID;

public record AuthResponse(
        String token,
        UUID userId,
        String email,
        UserRole role,
        String apiKey
) {}