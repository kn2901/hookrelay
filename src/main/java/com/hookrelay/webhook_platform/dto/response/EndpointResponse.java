package com.hookrelay.webhook_platform.dto.response;

import com.hookrelay.webhook_platform.entity.EndpointStatus;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record EndpointResponse(
        UUID id,
        String url,
        String secret,
        String description,
        EndpointStatus status,
        List<String> eventTypes,
        Instant createdAt,
        Instant updatedAt
) {}