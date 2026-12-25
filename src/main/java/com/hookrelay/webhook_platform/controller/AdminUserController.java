package com.hookrelay.webhook_platform.controller;

import com.hookrelay.webhook_platform.dto.request.AuthRequest;
import com.hookrelay.webhook_platform.dto.response.UserResponse;
import com.hookrelay.webhook_platform.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

    private final AuthService authService;

    public AdminUserController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createClient(@Valid @RequestBody AuthRequest request) {
        return authService.createClientUser(request);
    }

    @GetMapping
    public List<UserResponse> listUsers() {
        return authService.listAllUsers();
    }
}