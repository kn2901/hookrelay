package com.hookrelay.webhook_platform.worker;

import com.hookrelay.webhook_platform.entity.Delivery;
import com.hookrelay.webhook_platform.repository.DeliveryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;

@Component
public class DeliveryDispatcher {

    private static final Logger log = LoggerFactory.getLogger(DeliveryDispatcher.class);

    private final DeliveryRepository deliveryRepository;
    private final DeliveryWorker deliveryWorker;
    private final Executor deliveryExecutor;
    private final TransactionTemplate transactionTemplate;
    private final int batchSize;
    private final long stuckLockSeconds;

    public DeliveryDispatcher(
            DeliveryRepository deliveryRepository,
            DeliveryWorker deliveryWorker,
            @Qualifier("webhookDeliveryExecutor") Executor deliveryExecutor,
            TransactionTemplate transactionTemplate,
            @Value("${webhook.delivery.batch-size:50}") int batchSize,
            @Value("${webhook.delivery.stuck-lock-seconds:120}") long stuckLockSeconds) {
        this.deliveryRepository = deliveryRepository;
        this.deliveryWorker = deliveryWorker;
        this.deliveryExecutor = deliveryExecutor;
        this.transactionTemplate = transactionTemplate;
        this.batchSize = batchSize;
        this.stuckLockSeconds = stuckLockSeconds;
    }

    @Scheduled(fixedDelay = 1000)
    public void pollAndDispatch() {
        List<UUID> claimedIds = transactionTemplate.execute(status -> {
            List<Delivery> dueDeliveries = deliveryRepository.findDueDeliveriesForUpdate(batchSize);
            if (dueDeliveries.isEmpty()) {
                return List.of();
            }
            dueDeliveries.forEach(Delivery::markInProgress);
            return dueDeliveries.stream().map(Delivery::getId).toList();
        });

        if (claimedIds == null || claimedIds.isEmpty()) {
            return;
        }

        for (UUID deliveryId : claimedIds) {
            try {
                deliveryExecutor.execute(() -> deliveryWorker.deliver(deliveryId));
            } catch (RejectedExecutionException ex) {
                log.warn("Worker pool saturated; delivery {} will be recovered by sweeper", deliveryId);
            }
        }
    }

    @Scheduled(fixedDelay = 60_000)
    public void recoverStuckDeliveries() {
        Instant staleThreshold = Instant.now().minusSeconds(stuckLockSeconds);
        Integer recovered = transactionTemplate.execute(
                status -> deliveryRepository.resetStuckDeliveries(staleThreshold));

        if (recovered != null && recovered > 0) {
            log.warn("Crash recovery sweeper reset {} stuck IN_PROGRESS deliveries", recovered);
        }
    }
}