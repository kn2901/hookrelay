package com.hookrelay.webhook_platform.dto.response;

import java.util.UUID;

public record BulkReplayResponse(
        UUID endpointId,
        int replayedCount
) {}