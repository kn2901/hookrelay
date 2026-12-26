package com.hookrelay.webhook_platform.repository;

import com.hookrelay.webhook_platform.entity.Event;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EventRepository extends JpaRepository<Event, UUID> {

    Optional<Event> findByUserIdAndIdempotencyKey(UUID userId, String idempotencyKey);

    List<Event> findAllByUserIdOrderByCreatedAtDesc(UUID userId);
}