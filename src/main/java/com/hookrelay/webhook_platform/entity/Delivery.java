package com.hookrelay.webhook_platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "deliveries",
        uniqueConstraints = @UniqueConstraint(columnNames = {"event_id", "endpoint_id"})
)
public class Delivery {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "event_id", nullable = false, updatable = false)
    private UUID eventId;

    @Column(name = "endpoint_id", nullable = false, updatable = false)
    private UUID endpointId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DeliveryStatus status;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount;

    @Column(name = "max_attempts", nullable = false)
    private int maxAttempts;

    @Column(name = "next_retry_at", nullable = false)
    private Instant nextRetryAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "locked_at")
    private Instant lockedAt;

    protected Delivery() {
        // Required by JPA/Hibernate
    }

    public Delivery(UUID eventId, UUID endpointId, int maxAttempts) {
        Instant now = Instant.now();
        this.eventId = eventId;
        this.endpointId = endpointId;
        this.status = DeliveryStatus.PENDING;
        this.attemptCount = 0;
        this.maxAttempts = maxAttempts;
        this.nextRetryAt = now;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEventId() {
        return eventId;
    }

    public UUID getEndpointId() {
        return endpointId;
    }

    public DeliveryStatus getStatus() {
        return status;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public int getMaxAttempts() {
        return maxAttempts;
    }

    public Instant getNextRetryAt() {
        return nextRetryAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getLockedAt() {
        return lockedAt;
    }

    public void markInProgress() {
        Instant now = Instant.now();
        this.status = DeliveryStatus.IN_PROGRESS;
        this.lockedAt = now;
        this.updatedAt = now;
    }

    public void markSuccess(int attemptNumber) {
        Instant now = Instant.now();
        this.status = DeliveryStatus.SUCCESS;
        this.attemptCount = attemptNumber;
        this.lockedAt = null;
        this.updatedAt = now;
    }

    public void scheduleRetry(int attemptNumber, Instant nextRetryAt) {
        Instant now = Instant.now();
        this.status = DeliveryStatus.RETRYING;
        this.attemptCount = attemptNumber;
        this.nextRetryAt = nextRetryAt;
        this.lockedAt = null;
        this.updatedAt = now;
    }

    public void markDead(int attemptNumber) {
        Instant now = Instant.now();
        this.status = DeliveryStatus.DEAD;
        this.attemptCount = attemptNumber;
        this.lockedAt = null;
        this.updatedAt = now;
    }

    public void replay(int extraAttempts) {
        Instant now = Instant.now();
        this.status = DeliveryStatus.PENDING;
        this.maxAttempts = this.attemptCount + extraAttempts;
        this.nextRetryAt = now;
        this.lockedAt = null;
        this.updatedAt = now;
    }
}