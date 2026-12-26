package com.hookrelay.webhook_platform.security;

import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;

@Component
public class HmacSigner {

    private static final String ALGORITHM = "HmacSHA256";

    public String sign(String secret, long timestamp, String payload) {
        String signature = computeHexSignature(secret, timestamp, payload);
        return "t=" + timestamp + ",v1=" + signature;
    }

    public boolean verify(String secret, String signatureHeader, String payload, long toleranceSeconds) {
        if (signatureHeader == null || signatureHeader.isBlank()) {
            return false;
        }

        Long timestamp = null;
        String receivedSignature = null;

        for (String part : signatureHeader.split(",")) {
            String[] kv = part.trim().split("=", 2);
            if (kv.length != 2) {
                continue;
            }
            if ("t".equals(kv[0])) {
                try {
                    timestamp = Long.parseLong(kv[1]);
                } catch (NumberFormatException ex) {
                    return false;
                }
            } else if ("v1".equals(kv[0])) {
                receivedSignature = kv[1];
            }
        }

        if (timestamp == null || receivedSignature == null) {
            return false;
        }

        long ageSeconds = Math.abs(Instant.now().getEpochSecond() - timestamp);
        if (ageSeconds > toleranceSeconds) {
            return false;
        }

        String expectedSignature = computeHexSignature(secret, timestamp, payload);
        return MessageDigest.isEqual(
                expectedSignature.getBytes(StandardCharsets.UTF_8),
                receivedSignature.getBytes(StandardCharsets.UTF_8)
        );
    }

    private String computeHexSignature(String secret, long timestamp, String payload) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            SecretKeySpec keySpec = new SecretKeySpec(
                    secret.getBytes(StandardCharsets.UTF_8),
                    ALGORITHM
            );
            mac.init(keySpec);
            String signedPayload = timestamp + "." + payload;
            byte[] hash = mac.doFinal(signedPayload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to compute HMAC-SHA256 signature", ex);
        }
    }
}