package com.hookrelay.webhook_platform.security;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.HexFormat;

@Component
public class ApiKeyGenerator {

    private static final String PREFIX = "wk_live_";
    private static final int KEY_BYTES = 32;

    private final SecureRandom secureRandom = new SecureRandom();

    public String generate() {
        byte[] randomBytes = new byte[KEY_BYTES];
        secureRandom.nextBytes(randomBytes);
        return PREFIX + HexFormat.of().formatHex(randomBytes);
    }
}