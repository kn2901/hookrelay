package com.hookrelay.webhook_platform.service;

import com.hookrelay.webhook_platform.dto.request.AuthRequest;
import com.hookrelay.webhook_platform.dto.response.AuthResponse;
import com.hookrelay.webhook_platform.dto.response.UserResponse;
import com.hookrelay.webhook_platform.entity.User;
import com.hookrelay.webhook_platform.entity.UserRole;
import com.hookrelay.webhook_platform.repository.UserRepository;
import com.hookrelay.webhook_platform.security.ApiKeyGenerator;
import com.hookrelay.webhook_platform.security.TokenService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ApiKeyGenerator apiKeyGenerator;
    private final TokenService tokenService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            ApiKeyGenerator apiKeyGenerator,
            TokenService tokenService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.apiKeyGenerator = apiKeyGenerator;
        this.tokenService = tokenService;
    }

    @Transactional
    public AuthResponse register(AuthRequest request) {
        User user = saveNewClient(request);
        String token = tokenService.generateToken(user);
        return new AuthResponse(
                token, user.getId(), user.getEmail(), user.getRole(), user.getApiKey());
    }

    @Transactional
    public UserResponse createClientUser(AuthRequest request) {
        return toUserResponse(saveNewClient(request));
    }

    private User saveNewClient(AuthRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        }

        String passwordHash = passwordEncoder.encode(request.password());
        String apiKey = apiKeyGenerator.generate();

        return userRepository.save(
                new User(normalizedEmail, passwordHash, apiKey, UserRole.CLIENT));
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listAllUsers() {
        return userRepository.findAll().stream()
                .map(this::toUserResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public AuthResponse login(AuthRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        String token = tokenService.generateToken(user);
        return new AuthResponse(
                token, user.getId(), user.getEmail(), user.getRole(), user.getApiKey());
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "User not found"));

        return toUserResponse(user);
    }

    private UserResponse toUserResponse(User user) {
        return new UserResponse(
                user.getId(), user.getEmail(), user.getRole(), user.getApiKey(), user.getCreatedAt());
    }
}