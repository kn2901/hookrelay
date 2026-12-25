package com.hookrelay.webhook_platform.dto.request;

import com.hookrelay.webhook_platform.entity.EndpointStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdateEndpointRequest(
        @NotBlank(message = "URL is required")
        @Size(max = 2048, message = "URL must be at most 2048 characters")
        String url,

        @Size(max = 255, message = "Description must be at most 255 characters")
        String description,

        @NotNull(message = "Status is required")
        EndpointStatus status,

        @NotEmpty(message = "At least one event type is required")
        Set<@NotBlank(message = "Event type cannot be blank")
        @Size(max = 100, message = "Event type must be at most 100 characters") String> eventTypes
) {}