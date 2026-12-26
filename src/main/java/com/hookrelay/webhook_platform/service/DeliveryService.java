package com.hookrelay.webhook_platform.service;

import com.hookrelay.webhook_platform.dto.response.BulkReplayResponse;
import com.hookrelay.webhook_platform.dto.response.DeliveryAttemptResponse;
import com.hookrelay.webhook_platform.dto.response.DeliveryResponse;
import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.entity.DeliveryAttempt;
import com.hookrelay.webhook_platform.entity.DeliveryStatus;
import com.hookrelay.webhook_platform.entity.Event;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import com.hookrelay.webhook_platform.repository.DeliveryAttemptRepository;
import com.hookrelay.webhook_platform.repository.DeliveryRepository;
import com.hookrelay.webhook_platform.repository.EventRepository;
import com.hookrelay.webhook_platform.repository.WebhookEndpointRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class DeliveryService {

    private static final int REPLAY_EXTRA_ATTEMPTS = 3;

    private final DeliveryRepository deliveryRepository;
    private final DeliveryAttemptRepository attemptRepository;
    private final EventRepository eventRepository;
    private final WebhookEndpointRepository endpointRepository;

    public DeliveryService(
            DeliveryRepository deliveryRepository,
            DeliveryAttemptRepository attemptRepository,
            EventRepository eventRepository,
            WebhookEndpointRepository endpointRepository) {
        this.deliveryRepository = deliveryRepository;
        this.attemptRepository = attemptRepository;
        this.eventRepository = eventRepository;
        this.endpointRepository = endpointRepository;
    }

    @Transactional(readOnly = true)
    public List<DeliveryResponse> listDeliveries(UUID userId, DeliveryStatus status) {
        List<Delivery> deliveries = (status == null)
                ? deliveryRepository.findAllByUserId(userId)
                : deliveryRepository.findAllByUserIdAndStatus(userId, status);

        if (deliveries.isEmpty()) {
            return List.of();
        }

        Set<UUID> eventIds = deliveries.stream()
                .map(Delivery::getEventId)
                .collect(Collectors.toSet());
        Set<UUID> endpointIds = deliveries.stream()
                .map(Delivery::getEndpointId)
                .collect(Collectors.toSet());

        Map<UUID, Event> eventsById = eventRepository.findAllById(eventIds).stream()
                .collect(Collectors.toMap(Event::getId, Function.identity()));
        Map<UUID, WebhookEndpoint> endpointsById = endpointRepository.findAllById(endpointIds).stream()
                .collect(Collectors.toMap(WebhookEndpoint::getId, Function.identity()));

        return deliveries.stream()
                .map(delivery -> toDeliveryResponse(
                        delivery,
                        eventsById.get(delivery.getEventId()),
                        endpointsById.get(delivery.getEndpointId())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public DeliveryResponse getDelivery(UUID userId, UUID deliveryId) {
        Delivery delivery = findOwnedDelivery(userId, deliveryId);
        Event event = eventRepository.findById(delivery.getEventId()).orElse(null);
        WebhookEndpoint endpoint = endpointRepository.findById(delivery.getEndpointId()).orElse(null);
        return toDeliveryResponse(delivery, event, endpoint);
    }

    @Transactional(readOnly = true)
    public List<DeliveryAttemptResponse> getDeliveryAttempts(UUID userId, UUID deliveryId) {
        findOwnedDelivery(userId, deliveryId);

        return attemptRepository.findAllByDeliveryIdOrderByAttemptNumberAsc(deliveryId).stream()
                .map(this::toAttemptResponse)
                .toList();
    }

    @Transactional
    public DeliveryResponse replayDelivery(UUID userId, UUID deliveryId) {
        Delivery delivery = findOwnedDelivery(userId, deliveryId);

        if (delivery.getStatus() != DeliveryStatus.DEAD) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only DEAD deliveries can be replayed (current status: " + delivery.getStatus() + ")"
            );
        }

        delivery.replay(REPLAY_EXTRA_ATTEMPTS);

        Event event = eventRepository.findById(delivery.getEventId()).orElse(null);
        WebhookEndpoint endpoint = endpointRepository.findById(delivery.getEndpointId()).orElse(null);
        return toDeliveryResponse(delivery, event, endpoint);
    }

    @Transactional
    public BulkReplayResponse replayDeadForEndpoint(UUID userId, UUID endpointId) {
        endpointRepository.findByIdAndUserId(endpointId, userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Webhook endpoint not found"));

        List<Delivery> deadDeliveries = deliveryRepository.findAllByEndpointIdAndStatus(
                endpointId, DeliveryStatus.DEAD);

        deadDeliveries.forEach(delivery -> delivery.replay(REPLAY_EXTRA_ATTEMPTS));

        return new BulkReplayResponse(endpointId, deadDeliveries.size());
    }

    private Delivery findOwnedDelivery(UUID userId, UUID deliveryId) {
        return deliveryRepository.findByIdAndUserId(deliveryId, userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Delivery not found"));
    }

    private DeliveryResponse toDeliveryResponse(
            Delivery delivery,
            Event event,
            WebhookEndpoint endpoint) {
        return new DeliveryResponse(
                delivery.getId(),
                delivery.getEventId(),
                event != null ? event.getEventType() : null,
                delivery.getEndpointId(),
                endpoint != null ? endpoint.getUrl() : null,
                delivery.getStatus(),
                delivery.getAttemptCount(),
                delivery.getMaxAttempts(),
                delivery.getNextRetryAt(),
                delivery.getCreatedAt(),
                delivery.getUpdatedAt()
        );
    }

    private DeliveryAttemptResponse toAttemptResponse(DeliveryAttempt attempt) {
        return new DeliveryAttemptResponse(
                attempt.getId(),
                attempt.getAttemptNumber(),
                attempt.getHttpStatusCode(),
                attempt.getResponseBody(),
                attempt.getErrorMessage(),
                attempt.getLatencyMs(),
                attempt.getAttemptedAt()
        );
    }
}