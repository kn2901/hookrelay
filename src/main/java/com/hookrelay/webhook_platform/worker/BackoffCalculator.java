package com.hookrelay.webhook_platform.worker;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.ThreadLocalRandom;

@Component
public class BackoffCalculator {

    private final long baseDelaySeconds;
    private final long maxDelaySeconds;

    public BackoffCalculator(
            @Value("${webhook.delivery.base-delay-seconds:10}") long baseDelaySeconds,
            @Value("${webhook.delivery.max-delay-seconds:3600}") long maxDelaySeconds) {
        this.baseDelaySeconds = baseDelaySeconds;
        this.maxDelaySeconds = maxDelaySeconds;
    }

    public Instant calculateNextRetryAt(int failedAttemptNumber) {
        int exponent = Math.max(0, Math.min(failedAttemptNumber - 1, 20));
        long rawDelay = baseDelaySeconds * (1L << exponent);
        long cappedDelay = Math.min(rawDelay, maxDelaySeconds);

        // Add 0% to 20% random jitter to prevent Thundering Herd retry spikes
        long maxJitter = Math.max(1L, cappedDelay / 5);
        long jitter = ThreadLocalRandom.current().nextLong(0, maxJitter + 1);

        return Instant.now().plusSeconds(cappedDelay + jitter);
    }
}