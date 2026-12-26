package com.hookrelay.webhook_platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "webhook_endpoints")
public class WebhookEndpoint {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(nullable = false, length = 2048)
    private String url;

    @Column(nullable = false)
    private String secret;

    @Column(length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EndpointStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "consecutive_failures", nullable = false)
    private int consecutiveFailures;

    protected WebhookEndpoint() {
        // Required by JPA/Hibernate
    }

    public WebhookEndpoint(UUID userId, String url, String secret, String description) {
        Instant now = Instant.now();
        this.userId = userId;
        this.url = url;
        this.secret = secret;
        this.description = description;
        this.status = EndpointStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
        this.consecutiveFailures = 0;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getUrl() {
        return url;
    }

    public String getSecret() {
        return secret;
    }

    public String getDescription() {
        return description;
    }

    public EndpointStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public int getConsecutiveFailures() {
        return consecutiveFailures;
    }

    public void recordDeliverySuccess() {
        if (this.consecutiveFailures > 0) {
            this.consecutiveFailures = 0;
            this.updatedAt = Instant.now();
        }
    }

    public boolean recordDeadDelivery(int maxConsecutiveFailures) {
        this.consecutiveFailures++;
        this.updatedAt = Instant.now();
        if (this.consecutiveFailures >= maxConsecutiveFailures && this.status == EndpointStatus.ACTIVE) {
            this.status = EndpointStatus.DISABLED;
            return true;
        }
        return false;
    }

    public void updateDetails(String url, String description, EndpointStatus status) {
        if (this.status == EndpointStatus.DISABLED && status == EndpointStatus.ACTIVE) {
            this.consecutiveFailures = 0;
        }
        this.url = url;
        this.description = description;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public void rotateSecret(String newSecret) {
        this.secret = newSecret;
        this.updatedAt = Instant.now();
    }
}