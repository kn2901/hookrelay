package com.hookrelay.webhook_platform.service;

import com.hookrelay.webhook_platform.dto.request.CreateEndpointRequest;
import com.hookrelay.webhook_platform.dto.request.UpdateEndpointRequest;
import com.hookrelay.webhook_platform.dto.response.EndpointResponse;
import com.hookrelay.webhook_platform.entity.EndpointSubscription;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import com.hookrelay.webhook_platform.repository.EndpointSubscriptionRepository;
import com.hookrelay.webhook_platform.repository.WebhookEndpointRepository;
import com.hookrelay.webhook_platform.security.UrlValidator;
import com.hookrelay.webhook_platform.security.WebhookSecretGenerator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class WebhookEndpointService {

    private final WebhookEndpointRepository endpointRepository;
    private final EndpointSubscriptionRepository subscriptionRepository;
    private final UrlValidator urlValidator;
    private final WebhookSecretGenerator secretGenerator;

    public WebhookEndpointService(
            WebhookEndpointRepository endpointRepository,
            EndpointSubscriptionRepository subscriptionRepository,
            UrlValidator urlValidator,
            WebhookSecretGenerator secretGenerator) {
        this.endpointRepository = endpointRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.urlValidator = urlValidator;
        this.secretGenerator = secretGenerator;
    }

    @Transactional
    public EndpointResponse createEndpoint(UUID userId, CreateEndpointRequest request) {
        String cleanUrl = request.url().trim();
        urlValidator.validate(cleanUrl);

        String secret = secretGenerator.generate();
        String description = trimOrNull(request.description());

        WebhookEndpoint endpoint = endpointRepository.save(
                new WebhookEndpoint(userId, cleanUrl, secret, description)
        );

        List<String> eventTypes = normalizeEventTypes(request.eventTypes());
        saveSubscriptions(endpoint.getId(), eventTypes);

        return toResponse(endpoint, eventTypes);
    }

    @Transactional(readOnly = true)
    public List<EndpointResponse> listEndpoints(UUID userId) {
        List<WebhookEndpoint> endpoints = endpointRepository.findAllByUserIdOrderByCreatedAtDesc(userId);
        if (endpoints.isEmpty()) {
            return List.of();
        }

        List<UUID> endpointIds = endpoints.stream()
                .map(WebhookEndpoint::getId)
                .toList();

        Map<UUID, List<String>> eventsByEndpoint = subscriptionRepository
                .findAllByEndpointIdIn(endpointIds)
                .stream()
                .collect(Collectors.groupingBy(
                        EndpointSubscription::getEndpointId,
                        Collectors.mapping(EndpointSubscription::getEventType, Collectors.toList())
                ));

        return endpoints.stream()
                .map(ep -> {
                    List<String> sortedEvents = eventsByEndpoint
                            .getOrDefault(ep.getId(), List.of())
                            .stream()
                            .sorted()
                            .toList();
                    return toResponse(ep, sortedEvents);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public EndpointResponse getEndpoint(UUID userId, UUID endpointId) {
        WebhookEndpoint endpoint = findOwnedEndpoint(userId, endpointId);
        List<String> eventTypes = loadSortedEventTypes(endpointId);
        return toResponse(endpoint, eventTypes);
    }

    @Transactional
    public EndpointResponse updateEndpoint(UUID userId, UUID endpointId, UpdateEndpointRequest request) {
        String cleanUrl = request.url().trim();
        urlValidator.validate(cleanUrl);

        WebhookEndpoint endpoint = findOwnedEndpoint(userId, endpointId);
        endpoint.updateDetails(cleanUrl, trimOrNull(request.description()), request.status());

        subscriptionRepository.deleteAllByEndpointId(endpointId);
        subscriptionRepository.flush();

        List<String> eventTypes = normalizeEventTypes(request.eventTypes());
        saveSubscriptions(endpointId, eventTypes);

        return toResponse(endpoint, eventTypes);
    }

    @Transactional
    public EndpointResponse rotateSecret(UUID userId, UUID endpointId) {
        WebhookEndpoint endpoint = findOwnedEndpoint(userId, endpointId);
        endpoint.rotateSecret(secretGenerator.generate());

        List<String> eventTypes = loadSortedEventTypes(endpointId);
        return toResponse(endpoint, eventTypes);
    }

    @Transactional
    public void deleteEndpoint(UUID userId, UUID endpointId) {
        WebhookEndpoint endpoint = findOwnedEndpoint(userId, endpointId);
        endpointRepository.delete(endpoint);
    }

    private WebhookEndpoint findOwnedEndpoint(UUID userId, UUID endpointId) {
        return endpointRepository.findByIdAndUserId(endpointId, userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Webhook endpoint not found"));
    }

    private List<String> loadSortedEventTypes(UUID endpointId) {
        return subscriptionRepository.findAllByEndpointId(endpointId).stream()
                .map(EndpointSubscription::getEventType)
                .sorted()
                .toList();
    }

    private void saveSubscriptions(UUID endpointId, List<String> eventTypes) {
        List<EndpointSubscription> subscriptions = eventTypes.stream()
                .map(type -> new EndpointSubscription(endpointId, type))
                .toList();
        subscriptionRepository.saveAll(subscriptions);
    }

    private List<String> normalizeEventTypes(Set<String> rawEventTypes) {
        return rawEventTypes.stream()
                .map(String::trim)
                .distinct()
                .sorted()
                .toList();
    }

    private String trimOrNull(String value) {
        return value != null ? value.trim() : null;
    }

    private EndpointResponse toResponse(WebhookEndpoint ep, List<String> eventTypes) {
        return new EndpointResponse(
                ep.getId(),
                ep.getUrl(),
                ep.getSecret(),
                ep.getDescription(),
                ep.getStatus(),
                eventTypes,
                ep.getCreatedAt(),
                ep.getUpdatedAt()
        );
    }
}