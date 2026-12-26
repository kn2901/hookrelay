package com.hookrelay.webhook_platform.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.Map;

public record CreateEventRequest(
        @NotBlank(message = "Event type is required")
        @Size(max = 100, message = "Event type must be at most 100 characters")
        String eventType,

        @NotEmpty(message = "Payload must be a non-empty JSON object")
        Map<String, Object> payload
) {}