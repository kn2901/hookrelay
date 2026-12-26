package com.hookrelay.webhook_platform.controller;

import com.hookrelay.webhook_platform.dto.request.CreateEndpointRequest;
import com.hookrelay.webhook_platform.dto.request.UpdateEndpointRequest;
import com.hookrelay.webhook_platform.dto.response.EndpointResponse;
import com.hookrelay.webhook_platform.service.WebhookEndpointService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/endpoints")
public class WebhookEndpointController {

    private final WebhookEndpointService endpointService;

    public WebhookEndpointController(WebhookEndpointService endpointService) {
        this.endpointService = endpointService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EndpointResponse create(
            Authentication authentication,
            @Valid @RequestBody CreateEndpointRequest request) {
        return endpointService.createEndpoint(extractUserId(authentication), request);
    }

    @GetMapping
    public List<EndpointResponse> list(Authentication authentication) {
        return endpointService.listEndpoints(extractUserId(authentication));
    }

    @GetMapping("/{id}")
    public EndpointResponse getById(
            Authentication authentication,
            @PathVariable UUID id) {
        return endpointService.getEndpoint(extractUserId(authentication), id);
    }

    @PutMapping("/{id}")
    public EndpointResponse update(
            Authentication authentication,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateEndpointRequest request) {
        return endpointService.updateEndpoint(extractUserId(authentication), id, request);
    }

    @PostMapping("/{id}/rotate-secret")
    public EndpointResponse rotateSecret(
            Authentication authentication,
            @PathVariable UUID id) {
        return endpointService.rotateSecret(extractUserId(authentication), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            Authentication authentication,
            @PathVariable UUID id) {
        endpointService.deleteEndpoint(extractUserId(authentication), id);
    }

    private UUID extractUserId(Authentication authentication) {
        return UUID.fromString(authentication.getName());
    }
}