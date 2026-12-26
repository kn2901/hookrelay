package com.hookrelay.webhook_platform.worker;

import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.entity.DeliveryAttempt;
import com.hookrelay.webhook_platform.entity.Event;
import com.hookrelay.webhook_platform.entity.WebhookEndpoint;
import com.hookrelay.webhook_platform.repository.DeliveryAttemptRepository;
import com.hookrelay.webhook_platform.repository.DeliveryRepository;
import com.hookrelay.webhook_platform.repository.EventRepository;
import com.hookrelay.webhook_platform.repository.WebhookEndpointRepository;
import com.hookrelay.webhook_platform.security.HmacSigner;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Component
public class DeliveryWorker {

    private static final Logger log = LoggerFactory.getLogger(DeliveryWorker.class);
    private static final int MAX_RESPONSE_BODY_BYTES = 2048;

    private final DeliveryRepository deliveryRepository;
    private final DeliveryAttemptRepository attemptRepository;
    private final EventRepository eventRepository;
    private final WebhookEndpointRepository endpointRepository;
    private final RestClient webhookRestClient;
    private final HmacSigner hmacSigner;
    private final BackoffCalculator backoffCalculator;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final int maxConsecutiveFailures;

    public DeliveryWorker(
            DeliveryRepository deliveryRepository,
            DeliveryAttemptRepository attemptRepository,
            EventRepository eventRepository,
            WebhookEndpointRepository endpointRepository,
            RestClient webhookRestClient,
            HmacSigner hmacSigner,
            BackoffCalculator backoffCalculator,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            @Value("${webhook.delivery.max-consecutive-failures:10}") int maxConsecutiveFailures) {
        this.deliveryRepository = deliveryRepository;
        this.attemptRepository = attemptRepository;
        this.eventRepository = eventRepository;
        this.endpointRepository = endpointRepository;
        this.webhookRestClient = webhookRestClient;
        this.hmacSigner = hmacSigner;
        this.backoffCalculator = backoffCalculator;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        this.maxConsecutiveFailures = maxConsecutiveFailures;
    }

    public void deliver(UUID deliveryId) {
        try {
            // 1. Load delivery, event, and endpoint (short read, no long transaction)
            Delivery delivery = deliveryRepository.findById(deliveryId).orElse(null);
            if (delivery == null) {
                return;
            }
            Event event = eventRepository.findById(delivery.getEventId()).orElse(null);
            WebhookEndpoint endpoint = endpointRepository.findById(delivery.getEndpointId()).orElse(null);
            if (event == null || endpoint == null) {
                return;
            }

            int attemptNumber = delivery.getAttemptCount() + 1;
            String requestBody = buildSignedPayload(event);

            // 2. Send outbound HTTP POST (NO database transaction open while waiting on network!)
            HttpAttemptResult result = sendHttpPost(endpoint, event, delivery.getId(), requestBody);

            // 3. Persist attempt log + update delivery & endpoint in one fast atomic transaction
            recordOutcome(deliveryId, endpoint.getId(), attemptNumber, result);
        } catch (Exception ex) {
            log.error("Unexpected error while processing delivery {}", deliveryId, ex);
        }
    }

    private String buildSignedPayload(Event event) {
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("id", event.getId().toString());
        envelope.put("type", event.getEventType());
        envelope.put("createdAt", event.getCreatedAt().toString());
        envelope.put("data", objectMapper.readTree(event.getPayload()));
        return objectMapper.writeValueAsString(envelope);
    }

    private HttpAttemptResult sendHttpPost(
            WebhookEndpoint endpoint,
            Event event,
            UUID deliveryId,
            String requestBody) {

        long timestamp = Instant.now().getEpochSecond();
        String signatureHeader = hmacSigner.sign(endpoint.getSecret(), timestamp, requestBody);
        long startNanos = System.nanoTime();

        try {
            return webhookRestClient.post()
                    .uri(endpoint.getUrl())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("User-Agent", "HookRelay-Webhook/1.0")
                    .header("X-Event-Id", event.getId().toString())
                    .header("X-Delivery-Id", deliveryId.toString())
                    .header("X-Event-Type", event.getEventType())
                    .header("X-Webhook-Timestamp", String.valueOf(timestamp))
                    .header("X-Webhook-Signature", signatureHeader)
                    .body(requestBody)
                    .exchange((req, res) -> {
                        long latencyMs = (System.nanoTime() - startNanos) / 1_000_000;
                        int statusCode = res.getStatusCode().value();
                        byte[] bodyBytes = res.getBody().readNBytes(MAX_RESPONSE_BODY_BYTES);
                        String responseBody = new String(bodyBytes, StandardCharsets.UTF_8);
                        boolean success = statusCode >= 200 && statusCode < 300;
                        return new HttpAttemptResult(success, statusCode, responseBody, null, latencyMs);
                    });
        } catch (Exception ex) {
            long latencyMs = (System.nanoTime() - startNanos) / 1_000_000;
            String message = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
            return new HttpAttemptResult(false, null, null, message, latencyMs);
        }
    }

    private void recordOutcome(
            UUID deliveryId,
            UUID endpointId,
            int attemptNumber,
            HttpAttemptResult result) {

        transactionTemplate.executeWithoutResult(status -> {
            Delivery delivery = deliveryRepository.findById(deliveryId).orElse(null);
            WebhookEndpoint endpoint = endpointRepository.findById(endpointId).orElse(null);
            if (delivery == null || endpoint == null) {
                return;
            }

            attemptRepository.save(new DeliveryAttempt(
                    deliveryId,
                    attemptNumber,
                    result.httpStatusCode(),
                    result.responseBody(),
                    result.errorMessage(),
                    result.latencyMs()
            ));

            if (result.success()) {
                delivery.markSuccess(attemptNumber);
                endpoint.recordDeliverySuccess();
                log.info("Delivery {} succeeded on attempt {} (status={}, {}ms)",
                        deliveryId, attemptNumber, result.httpStatusCode(), result.latencyMs());
            } else if (attemptNumber < delivery.getMaxAttempts()) {
                Instant nextRetryAt = backoffCalculator.calculateNextRetryAt(attemptNumber);
                delivery.scheduleRetry(attemptNumber, nextRetryAt);
                log.warn("Delivery {} failed attempt {}/{} (status={}, error={}) — retrying at {}",
                        deliveryId, attemptNumber, delivery.getMaxAttempts(),
                        result.httpStatusCode(), result.errorMessage(), nextRetryAt);
            } else {
                delivery.markDead(attemptNumber);
                boolean autoDisabled = endpoint.recordDeadDelivery(maxConsecutiveFailures);
                log.error("Delivery {} marked DEAD after {} attempts (status={}, error={})",
                        deliveryId, attemptNumber, result.httpStatusCode(), result.errorMessage());
                if (autoDisabled) {
                    log.warn("Endpoint {} auto-DISABLED after {} consecutive dead deliveries",
                            endpointId, maxConsecutiveFailures);
                }
            }
        });
    }

    private record HttpAttemptResult(
            boolean success,
            Integer httpStatusCode,
            String responseBody,
            String errorMessage,
            long latencyMs
    ) {}
}