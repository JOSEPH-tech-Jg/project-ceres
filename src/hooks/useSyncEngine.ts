/**
 * Project Ceres Edge Node Logger - Background Sync Engine Hook
 * 
 * This custom React hook manages the background synchronization engine.
 * It tracks network state and automatically syncs queued mutations when
 * the device comes back online.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getPendingMutations,
  dequeueMutation,
  updateMutationStatus,
  updateSupply,
  type SyncQueueItem,
} from '../utils/db';

/**
 * Sync engine state interface
 */
interface SyncEngineState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncTime: number | null;
  syncErrors: Array<{ id: string; error: string }>;
}

/**
 * Configuration for the sync engine
 */
const SYNC_CONFIG = {
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  MAX_RETRIES: 3,
  RETRY_DELAY: 5000, // 5 seconds
  SYNC_BATCH_SIZE: 10,
  SYNC_TIMEOUT: 30000, // 30 seconds
};

/**
 * Custom hook for background sync engine
 */
export const useSyncEngine = () => {
  const [state, setState] = useState<SyncEngineState>({
    isOnline: navigator.onLine,
    isSyncing: false,
    pendingCount: 0,
    lastSyncTime: null,
    syncErrors: [],
  });

  const syncInProgressRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Update sync engine state
   */
  const updateState = useCallback((updates: Partial<SyncEngineState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  }, []);

  /**
   * Handle online/offline status changes
   */
  useEffect(() => {
    const handleOnline = () => {
      console.log('[SyncEngine] Network status: online');
      updateState({ isOnline: true });
    };

    const handleOffline = () => {
      console.log('[SyncEngine] Network status: offline');
      updateState({ isOnline: false });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [updateState]);

  /**
   * Fetch pending mutations count
   */
  const refreshPendingCount = useCallback(async () => {
    try {
      const pendingMutations = await getPendingMutations();
      updateState({ pendingCount: pendingMutations.length });
    } catch (error) {
      console.error('[SyncEngine] Failed to fetch pending count:', error);
    }
  }, [updateState]);

  /**
   * Sync a single mutation to the server
   */
  const syncMutation = useCallback(
    async (mutation: SyncQueueItem): Promise<boolean> => {
      const { id, method, endpoint, body, supplyId } = mutation;

      try {
        console.log(`[SyncEngine] Syncing mutation ${id}: ${method} ${endpoint}`);

        // Create abort controller for this request
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), SYNC_CONFIG.SYNC_TIMEOUT);

        const response = await fetch(`${SYNC_CONFIG.API_BASE_URL}${endpoint}`, {
          method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const responseData = await response.json();
        console.log(`[SyncEngine] Mutation ${id} synced successfully`, responseData);

        // Remove from sync queue
        await dequeueMutation(id);

        // Update supply record sync status if supplyId exists
        if (supplyId) {
          try {
            await updateSupply(supplyId, { syncStatus: 'synced' });
          } catch (error) {
            console.error(`[SyncEngine] Failed to update supply ${supplyId}:`, error);
          }
        }

        return true;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`[SyncEngine] Failed to sync mutation ${id}:`, errorMessage);

        // Update mutation status to failed
        await updateMutationStatus(id, 'failed', errorMessage);

        // Add to sync errors
        updateState((prev) => ({
          syncErrors: [...prev.syncErrors, { id, error: errorMessage }],
        }));

        return false;
      }
    },
    [updateState]
  );

  /**
   * Process all pending mutations
   */
  const processPendingMutations = useCallback(async () => {
    if (syncInProgressRef.current || !state.isOnline) {
      return;
    }

    syncInProgressRef.current = true;
    updateState({ isSyncing: true, syncErrors: [] });

    // Create abort controller for the entire sync process
    abortControllerRef.current = new AbortController();

    try {
      console.log('[SyncEngine] Starting sync process...');

      const pendingMutations = await getPendingMutations();
      console.log(`[SyncEngine] Found ${pendingMutations.length} pending mutations`);

      let successCount = 0;
      let failureCount = 0;

      for (const mutation of pendingMutations) {
        // Check if sync was aborted
        if (abortControllerRef.current?.signal.aborted) {
          console.log('[SyncEngine] Sync process aborted');
          break;
        }

        // Check if we're still online
        if (!navigator.onLine) {
          console.log('[SyncEngine] Network lost during sync');
          break;
        }

        // Skip mutations that have exceeded max retries
        if (mutation.retryCount >= SYNC_CONFIG.MAX_RETRIES) {
          console.log(`[SyncEngine] Skipping mutation ${id} (max retries exceeded)`);
          failureCount++;
          continue;
        }

        const success = await syncMutation(mutation);
        if (success) {
          successCount++;
        } else {
          failureCount++;
        }

        // Add delay between mutations to avoid overwhelming the server
        if (pendingMutations.indexOf(mutation) < pendingMutations.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }

      console.log(`[SyncEngine] Sync complete: ${successCount} success, ${failureCount} failures`);

      updateState({
        lastSyncTime: Date.now(),
        pendingCount: Math.max(0, state.pendingCount - successCount),
      });

      // Refresh pending count
      await refreshPendingCount();
    } catch (error) {
      console.error('[SyncEngine] Sync process error:', error);
      updateState((prev) => ({
        syncErrors: [
          ...prev.syncErrors,
          { id: 'sync-process', error: error instanceof Error ? error.message : String(error) },
        ],
      }));
    } finally {
      syncInProgressRef.current = false;
      updateState({ isSyncing: false });
      abortControllerRef.current = null;
    }
  }, [state.isOnline, state.pendingCount, syncMutation, updateState, refreshPendingCount]);

  /**
   * Trigger sync when coming online
   */
  useEffect(() => {
    if (state.isOnline && state.pendingCount > 0 && !syncInProgressRef.current) {
      // Small delay to ensure network is stable
      const timeoutId = setTimeout(() => {
        processPendingMutations();
      }, 1000);

      return () => clearTimeout(timeoutId);
    }
  }, [state.isOnline, state.pendingCount, processPendingMutations]);

  /**
   * Refresh pending count on mount
   */
  useEffect(() => {
    refreshPendingCount();
  }, [refreshPendingCount]);

  /**
   * Manual sync trigger
   */
  const triggerSync = useCallback(() => {
    if (state.isOnline) {
      processPendingMutations();
    } else {
      console.warn('[SyncEngine] Cannot sync while offline');
    }
  }, [state.isOnline, processPendingMutations]);

  /**
   * Cancel ongoing sync
   */
  const cancelSync = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      console.log('[SyncEngine] Sync cancelled');
    }
  }, []);

  /**
   * Clear sync errors
   */
  const clearSyncErrors = useCallback(() => {
    updateState({ syncErrors: [] });
  }, [updateState]);

  return {
    ...state,
    triggerSync,
    cancelSync,
    clearSyncErrors,
    refreshPendingCount,
  };
};

export default useSyncEngine;
