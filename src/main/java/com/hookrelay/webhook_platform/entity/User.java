package com.hookrelay.webhook_platform.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "api_key", nullable = false, unique = true)
    private String apiKey;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role;

    public User() {
        // Required by JPA/Hibernate to instantiate the entity via reflection
    }

    public User(String email, String passwordHash, String apiKey, UserRole role) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.apiKey = apiKey;
        this.createdAt=Instant.now();
        this.role=role;
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getApiKey() {
        return apiKey;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public UserRole getRole() { return role; }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }
}
