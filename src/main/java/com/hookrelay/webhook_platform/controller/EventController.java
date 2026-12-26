package com.hookrelay.webhook_platform.controller;

import com.hookrelay.webhook_platform.dto.request.CreateEventRequest;
import com.hookrelay.webhook_platform.dto.response.EventResponse;
import com.hookrelay.webhook_platform.service.EventService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/events")
public class EventController {

    private final EventService eventService;

    public EventController(EventService eventService) {
        this.eventService = eventService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public EventResponse ingest(
            Authentication authentication,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CreateEventRequest request) {
        UUID userId = UUID.fromString(authentication.getName());
        return eventService.ingestEvent(userId, idempotencyKey, request);
    }

    @GetMapping
    public List<EventResponse> list(Authentication authentication) {
        UUID userId = UUID.fromString(authentication.getName());
        return eventService.listEvents(userId);
    }
}