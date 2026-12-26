package com.hookrelay.webhook_platform.service;

import com.hookrelay.webhook_platform.dto.request.CreateEventRequest;
import com.hookrelay.webhook_platform.dto.response.EventResponse;
import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.entity.EndpointStatus;
import com.hookrelay.webhook_platform.entity.Event;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import com.hookrelay.webhook_platform.repository.DeliveryRepository;
import com.hookrelay.webhook_platform.repository.EventRepository;
import com.hookrelay.webhook_platform.repository.WebhookEndpointRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class EventService {

    private final EventRepository eventRepository;
    private final DeliveryRepository deliveryRepository;
    private final WebhookEndpointRepository endpointRepository;
    private final ObjectMapper objectMapper;
    private final int defaultMaxAttempts;

    public EventService(
            EventRepository eventRepository,
            DeliveryRepository deliveryRepository,
            WebhookEndpointRepository endpointRepository,
            ObjectMapper objectMapper,
            @Value("${webhook.delivery.max-attempts:5}") int defaultMaxAttempts) {
        this.eventRepository = eventRepository;
        this.deliveryRepository = deliveryRepository;
        this.endpointRepository = endpointRepository;
        this.objectMapper = objectMapper;
        this.defaultMaxAttempts = defaultMaxAttempts;
    }

    @Transactional
    public EventResponse ingestEvent(
            UUID userId,
            String rawIdempotencyKey,
            CreateEventRequest request) {

        String idempotencyKey = resolveIdempotencyKey(rawIdempotencyKey);

        // 1. Idempotency check: if already processed for this user, return existing event
        Optional<Event> existing = eventRepository.findByUserIdAndIdempotencyKey(userId, idempotencyKey);
        if (existing.isPresent()) {
            Event event = existing.get();
            int queued = deliveryRepository.findAllByEventId(event.getId()).size();
            return toResponse(event, queued);
        }

        // 2. Save the immutable event
        String eventType = request.eventType().trim();
        String payloadJson = objectMapper.writeValueAsString(request.payload());
        Event event = eventRepository.save(
                new Event(userId, idempotencyKey, eventType, payloadJson)
        );

        // 3. Fan-Out: create 1 PENDING delivery job per matching ACTIVE endpoint
        List<WebhookEndpoint> matchingEndpoints = endpointRepository.findMatchingEndpoints(
                userId, EndpointStatus.ACTIVE, eventType
        );

        List<Delivery> deliveries = matchingEndpoints.stream()
                .map(endpoint -> new Delivery(event.getId(), endpoint.getId(), defaultMaxAttempts))
                .toList();

        if (!deliveries.isEmpty()) {
            deliveryRepository.saveAll(deliveries);
        }

        return toResponse(event, deliveries.size());
    }

    @Transactional(readOnly = true)
    public List<EventResponse> listEvents(UUID userId) {
        List<Event> events = eventRepository.findAllByUserIdOrderByCreatedAtDesc(userId);
        if (events.isEmpty()) {
            return List.of();
        }

        List<UUID> eventIds = events.stream()
                .map(Event::getId)
                .toList();

        Map<UUID, Long> deliveryCounts = deliveryRepository.findAllByEventIdIn(eventIds)
                .stream()
                .collect(Collectors.groupingBy(Delivery::getEventId, Collectors.counting()));

        return events.stream()
                .map(event -> toResponse(
                        event,
                        deliveryCounts.getOrDefault(event.getId(), 0L).intValue()
                ))
                .toList();
    }

    private String resolveIdempotencyKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return UUID.randomUUID().toString();
        }
        String trimmed = rawKey.trim();
        if (trimmed.length() > 255) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Idempotency-Key must be at most 255 characters");
        }
        return trimmed;
    }

    private EventResponse toResponse(Event event, int deliveriesQueued) {
        return new EventResponse(
                event.getId(),
                event.getIdempotencyKey(),
                event.getEventType(),
                event.getPayload(),
                deliveriesQueued,
                event.getCreatedAt()
        );
    }
}