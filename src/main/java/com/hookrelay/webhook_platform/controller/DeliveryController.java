package com.hookrelay.webhook_platform.controller;

import com.hookrelay.webhook_platform.dto.response.BulkReplayResponse;
import com.hookrelay.webhook_platform.dto.response.DeliveryAttemptResponse;
import com.hookrelay.webhook_platform.dto.response.DeliveryResponse;
import com.hookrelay.webhook_platform.entity.DeliveryStatus;
import com.hookrelay.webhook_platform.service.DeliveryService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class DeliveryController {

    private final DeliveryService deliveryService;

    public DeliveryController(DeliveryService deliveryService) {
        this.deliveryService = deliveryService;
    }

    @GetMapping("/deliveries")
    public List<DeliveryResponse> listDeliveries(
            Authentication authentication,
            @RequestParam(required = false) DeliveryStatus status) {
        return deliveryService.listDeliveries(extractUserId(authentication), status);
    }

    @GetMapping("/deliveries/{id}")
    public DeliveryResponse getDelivery(
            Authentication authentication,
            @PathVariable UUID id) {
        return deliveryService.getDelivery(extractUserId(authentication), id);
    }

    @GetMapping("/deliveries/{id}/attempts")
    public List<DeliveryAttemptResponse> getDeliveryAttempts(
            Authentication authentication,
            @PathVariable UUID id) {
        return deliveryService.getDeliveryAttempts(extractUserId(authentication), id);
    }

    @PostMapping("/deliveries/{id}/replay")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public DeliveryResponse replayDelivery(
            Authentication authentication,
            @PathVariable UUID id) {
        return deliveryService.replayDelivery(extractUserId(authentication), id);
    }

    @PostMapping("/endpoints/{endpointId}/replay-dead")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public BulkReplayResponse replayDeadForEndpoint(
            Authentication authentication,
            @PathVariable UUID endpointId) {
        return deliveryService.replayDeadForEndpoint(extractUserId(authentication), endpointId);
    }

    private UUID extractUserId(Authentication authentication) {
        return UUID.fromString(authentication.getName());
    }
}