package com.hookrelay.webhook_platform.mock;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class MockReceiverController {

    private final MockReceiverService mockReceiverService;

    public MockReceiverController(MockReceiverService mockReceiverService) {
        this.mockReceiverService = mockReceiverService;
    }

    // Public endpoint simulating an external subscriber server (authenticated by HMAC signature)
    @PostMapping("/mock-receiver/{serviceName}")
    public ResponseEntity<Map<String, Object>> receiveWebhook(
            @PathVariable String serviceName,
            @RequestHeader(value = "X-Delivery-Id", required = false) String deliveryId,
            @RequestHeader(value = "X-Event-Id", required = false) String eventId,
            @RequestHeader(value = "X-Event-Type", required = false) String eventType,
            @RequestHeader(value = "X-Webhook-Signature", required = false) String signature,
            @RequestBody(required = false) String rawBody) {

        var result = mockReceiverService.handleIncomingWebhook(
                serviceName, deliveryId, eventId, eventType, signature, rawBody);

        return ResponseEntity.status(result.status()).body(Map.of(
                "service", serviceName,
                "signatureVerified", result.signatureVerified(),
                "message", result.message()
        ));
    }

    // Authenticated control APIs for the React Playground UI
    @GetMapping("/api/v1/mock-receivers")
    public List<MockReceiverService.MockServiceState> getStates() {
        return mockReceiverService.getAllStates();
    }

    @PutMapping("/api/v1/mock-receivers/{serviceName}/mode")
    public MockReceiverService.MockServiceState updateMode(
            @PathVariable String serviceName,
            @RequestParam MockReceiverMode mode) {
        return mockReceiverService.setMode(serviceName, mode);
    }

    @DeleteMapping("/api/v1/mock-receivers/{serviceName}/logs")
    public void clearLogs(@PathVariable String serviceName) {
        mockReceiverService.clearLogs(serviceName);
    }
}