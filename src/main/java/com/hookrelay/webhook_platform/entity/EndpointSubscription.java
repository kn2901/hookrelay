package com.hookrelay.webhook_platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.util.UUID;

@Entity
@Table(
        name = "endpoint_subscriptions",
        uniqueConstraints = @UniqueConstraint(columnNames = {"endpoint_id", "event_type"})
)
public class EndpointSubscription {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "endpoint_id", nullable = false, updatable = false)
    private UUID endpointId;

    @Column(name = "event_type", nullable = false, length = 100)
    private String eventType;

    protected EndpointSubscription() {
        // Required by JPA/Hibernate
    }

    public EndpointSubscription(UUID endpointId, String eventType) {
        this.endpointId = endpointId;
        this.eventType = eventType;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEndpointId() {
        return endpointId;
    }

    public String getEventType() {
        return eventType;
    }
}