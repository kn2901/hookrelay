package com.hookrelay.webhook_platform.controller;

import com.hookrelay.webhook_platform.dto.request.CreateEndpointRequest;
import com.hookrelay.webhook_platform.dto.request.UpdateEndpointRequest;
import com.hookrelay.webhook_platform.dto.response.EndpointResponse;
import com.hookrelay.webhook_platform.service.WebhookEndpointService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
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
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateEndpointRequest request) {
        return endpointService.createEndpoint(extractUserId(jwt), request);
    }

    @GetMapping
    public List<EndpointResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return endpointService.listEndpoints(extractUserId(jwt));
    }

    @GetMapping("/{id}")
    public EndpointResponse getById(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id) {
        return endpointService.getEndpoint(extractUserId(jwt), id);
    }

    @PutMapping("/{id}")
    public EndpointResponse update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateEndpointRequest request) {
        return endpointService.updateEndpoint(extractUserId(jwt), id, request);
    }

    @PostMapping("/{id}/rotate-secret")
    public EndpointResponse rotateSecret(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id) {
        return endpointService.rotateSecret(extractUserId(jwt), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id) {
        endpointService.deleteEndpoint(extractUserId(jwt), id);
    }

    private UUID extractUserId(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}