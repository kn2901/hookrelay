package com.hookrelay.webhook_platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "delivery_attempts")
public class DeliveryAttempt {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "delivery_id", nullable = false, updatable = false)
    private UUID deliveryId;

    @Column(name = "attempt_number", nullable = false, updatable = false)
    private int attemptNumber;

    @Column(name = "http_status_code", updatable = false)
    private Integer httpStatusCode;

    @Column(name = "response_body", updatable = false, columnDefinition = "TEXT")
    private String responseBody;

    @Column(name = "error_message", updatable = false, columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "latency_ms", nullable = false, updatable = false)
    private long latencyMs;

    @Column(name = "attempted_at", nullable = false, updatable = false)
    private Instant attemptedAt;

    protected DeliveryAttempt() {
        // Required by JPA/Hibernate
    }

    public DeliveryAttempt(
            UUID deliveryId,
            int attemptNumber,
            Integer httpStatusCode,
            String responseBody,
            String errorMessage,
            long latencyMs) {
        this.deliveryId = deliveryId;
        this.attemptNumber = attemptNumber;
        this.httpStatusCode = httpStatusCode;
        this.responseBody = responseBody;
        this.errorMessage = errorMessage;
        this.latencyMs = latencyMs;
        this.attemptedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getDeliveryId() {
        return deliveryId;
    }

    public int getAttemptNumber() {
        return attemptNumber;
    }

    public Integer getHttpStatusCode() {
        return httpStatusCode;
    }

    public String getResponseBody() {
        return responseBody;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public long getLatencyMs() {
        return latencyMs;
    }

    public Instant getAttemptedAt() {
        return attemptedAt;
    }
}