package com.hookrelay.webhook_platform.dto.response;

import java.util.UUID;

public record AuthResponse(
        String token,
        UUID userId,
        String email,
        String apiKey
) {}