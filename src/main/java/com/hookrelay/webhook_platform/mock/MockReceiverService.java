package com.hookrelay.webhook_platform.mock;

import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import com.hookrelay.webhook_platform.repository.DeliveryRepository;
import com.hookrelay.webhook_platform.repository.WebhookEndpointRepository;
import com.hookrelay.webhook_platform.security.HmacSigner;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
public class MockReceiverService {

    private static final int MAX_LOGS_PER_SERVICE = 50;
    private static final long SIGNATURE_TOLERANCE_SECONDS = 300;
    private static final long SLOW_DELAY_MS = 7000;

    private final DeliveryRepository deliveryRepository;
    private final WebhookEndpointRepository endpointRepository;
    private final HmacSigner hmacSigner;

    private final Map<String, MockReceiverMode> modes = new ConcurrentHashMap<>();
    private final Map<String, Deque<ReceivedWebhookLog>> logs = new ConcurrentHashMap<>();

    public MockReceiverService(
            DeliveryRepository deliveryRepository,
            WebhookEndpointRepository endpointRepository,
            HmacSigner hmacSigner) {
        this.deliveryRepository = deliveryRepository;
        this.endpointRepository = endpointRepository;
        this.hmacSigner = hmacSigner;

        // Pre-register two realistic demo subscriber microservices
        modes.put("orders", MockReceiverMode.OK);
        modes.put("analytics", MockReceiverMode.OK);
    }

    public MockReceiveResult handleIncomingWebhook(
            String serviceName,
            String deliveryIdHeader,
            String eventIdHeader,
            String eventTypeHeader,
            String signatureHeader,
            String rawBody) {

        String key = normalizeServiceName(serviceName);
        MockReceiverMode mode = modes.getOrDefault(key, MockReceiverMode.OK);

        if (mode == MockReceiverMode.SLOW) {
            try {
                Thread.sleep(SLOW_DELAY_MS);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
            }
        }

        boolean signatureVerified = verifySignature(deliveryIdHeader, signatureHeader, rawBody);

        if (mode == MockReceiverMode.FAIL) {
            recordLog(key, eventIdHeader, eventTypeHeader, signatureVerified,
                    HttpStatus.INTERNAL_SERVER_ERROR.value(), rawBody);
            return new MockReceiveResult(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    signatureVerified,
                    "Simulated 500 error from mock service: " + key
            );
        }

        if (!signatureVerified) {
            recordLog(key, eventIdHeader, eventTypeHeader, false,
                    HttpStatus.UNAUTHORIZED.value(), rawBody);
            return new MockReceiveResult(
                    HttpStatus.UNAUTHORIZED,
                    false,
                    "Invalid or missing X-Webhook-Signature"
            );
        }

        recordLog(key, eventIdHeader, eventTypeHeader, true, HttpStatus.OK.value(), rawBody);
        return new MockReceiveResult(
                HttpStatus.OK,
                true,
                "Webhook received and HMAC signature verified by " + key
        );
    }

    public List<MockServiceState> getAllStates() {
        TreeSet<String> allServices = new TreeSet<>(modes.keySet());
        allServices.addAll(logs.keySet());

        List<MockServiceState> result = new ArrayList<>();
        for (String name : allServices) {
            MockReceiverMode mode = modes.getOrDefault(name, MockReceiverMode.OK);
            Deque<ReceivedWebhookLog> serviceLogs = logs.getOrDefault(name, new ConcurrentLinkedDeque<>());
            result.add(new MockServiceState(name, mode, new ArrayList<>(serviceLogs)));
        }
        return result;
    }

    public MockServiceState setMode(String serviceName, MockReceiverMode mode) {
        String key = normalizeServiceName(serviceName);
        modes.put(key, mode);
        Deque<ReceivedWebhookLog> serviceLogs = logs.getOrDefault(key, new ConcurrentLinkedDeque<>());
        return new MockServiceState(key, mode, new ArrayList<>(serviceLogs));
    }

    public void clearLogs(String serviceName) {
        logs.remove(normalizeServiceName(serviceName));
    }

    private boolean verifySignature(String deliveryIdHeader, String signatureHeader, String rawBody) {
        if (deliveryIdHeader == null || signatureHeader == null || rawBody == null) {
            return false;
        }
        try {
            UUID deliveryId = UUID.fromString(deliveryIdHeader.trim());
            Delivery delivery = deliveryRepository.findById(deliveryId).orElse(null);
            if (delivery == null) {
                return false;
            }
            WebhookEndpoint endpoint = endpointRepository.findById(delivery.getEndpointId()).orElse(null);
            if (endpoint == null) {
                return false;
            }
            return hmacSigner.verify(endpoint.getSecret(), signatureHeader, rawBody, SIGNATURE_TOLERANCE_SECONDS);
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private void recordLog(
            String serviceName,
            String eventId,
            String eventType,
            boolean signatureVerified,
            int responseStatus,
            String payload) {

        Deque<ReceivedWebhookLog> queue = logs.computeIfAbsent(
                serviceName, k -> new ConcurrentLinkedDeque<>());

        queue.addFirst(new ReceivedWebhookLog(
                UUID.randomUUID().toString(),
                eventId,
                eventType,
                signatureVerified,
                responseStatus,
                payload,
                Instant.now()
        ));

        while (queue.size() > MAX_LOGS_PER_SERVICE) {
            queue.pollLast();
        }
    }

    private String normalizeServiceName(String serviceName) {
        return serviceName.trim().toLowerCase();
    }

    public record MockReceiveResult(HttpStatus status, boolean signatureVerified, String message) {}

    public record MockServiceState(
            String serviceName,
            MockReceiverMode mode,
            List<ReceivedWebhookLog> recentLogs
    ) {}

    public record ReceivedWebhookLog(
            String id,
            String eventId,
            String eventType,
            boolean signatureVerified,
            int responseStatus,
            String payload,
            Instant receivedAt
    ) {}
}