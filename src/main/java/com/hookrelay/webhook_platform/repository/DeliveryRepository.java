package com.hookrelay.webhook_platform.repository;

import com.hookrelay.webhook_platform.entity.Delivery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface DeliveryRepository extends JpaRepository<Delivery, UUID> {

    List<Delivery> findAllByEventId(UUID eventId);
    List<Delivery> findAllByEventIdIn(Collection<UUID> eventIds);

}